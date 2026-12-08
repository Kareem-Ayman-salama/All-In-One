<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\Quiz;
use App\Models\QuizAttempt;
use App\Models\QuizQuestion;
use App\Models\User;
use App\Services\Operations\OperationRecorder;
use App\Support\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class QuizController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $org = $this->organization($request);

        $items = Quiz::query()
            ->with(['room:id,name', 'course:id,title,title_ar', 'creator:id,name'])
            ->withCount(['questions', 'attempts'])
            ->where('organization_id', $org->id)
            ->when($request->filled('roomId'), fn ($q) => $q->where('room_id', $request->string('roomId')))
            ->when($request->filled('courseId'), fn ($q) => $q->where('course_id', $request->string('courseId')))
            ->orderByDesc('created_at')
            ->paginate(min($request->integer('perPage', 50), 100));

        return ApiResponse::success($request, $items->items(), [
            'currentPage' => $items->currentPage(),
            'lastPage' => $items->lastPage(),
            'total' => $items->total(),
        ]);
    }

    public function store(Request $request, OperationRecorder $recorder): JsonResponse
    {
        $org = $this->organization($request);

        $validated = $request->validate([
            'roomId' => ['nullable', 'uuid', Rule::exists('rooms', 'id')->where('organization_id', $org->id)],
            'courseId' => ['nullable', 'uuid', Rule::exists('courses', 'id')->where('organization_id', $org->id)],
            'title' => ['required', 'string', 'min:2', 'max:200'],
            'titleAr' => ['nullable', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:5000'],
            'durationMinutes' => ['nullable', 'integer', 'min:1', 'max:360'],
            'passingScore' => ['nullable', 'integer', 'min:1', 'max:100'],
            'maxAttempts' => ['nullable', 'integer', 'min:1', 'max:50'],
            'isPublished' => ['nullable', 'boolean'],
            'questions' => ['nullable', 'array'],
            'questions.*.questionText' => ['required_with:questions', 'string'],
            'questions.*.questionTextAr' => ['nullable', 'string'],
            'questions.*.type' => ['required_with:questions', Rule::in(['mcq', 'true_false', 'short_answer'])],
            'questions.*.options' => ['nullable', 'array'],
            'questions.*.correctAnswer' => ['required_with:questions', 'string'],
            'questions.*.points' => ['nullable', 'integer', 'min:1'],
            'questions.*.explanation' => ['nullable', 'string'],
        ]);

        foreach ($validated['questions'] ?? [] as $index => $question) {
            if ($question['type'] !== 'short_answer' && empty($question['options'])) {
                throw ValidationException::withMessages([
                    "questions.{$index}.options" => ['Answer options are required for multiple-choice and true/false questions.'],
                ]);
            }
        }

        $quiz = DB::transaction(function () use ($validated, $org, $request): Quiz {
            $quiz = Quiz::query()->create([
                'organization_id' => $org->id,
                'created_by' => $request->user()->id,
                'room_id' => $validated['roomId'] ?? null,
                'course_id' => $validated['courseId'] ?? null,
                'title' => $validated['title'],
                'title_ar' => $validated['titleAr'] ?? null,
                'description' => $validated['description'] ?? null,
                'duration_minutes' => $validated['durationMinutes'] ?? 30,
                'passing_score' => $validated['passingScore'] ?? 60,
                'max_attempts' => $validated['maxAttempts'] ?? 1,
                'is_published' => $validated['isPublished'] ?? true,
            ]);

            if (! empty($validated['questions'])) {
                foreach ($validated['questions'] as $index => $q) {
                    QuizQuestion::query()->create([
                        'quiz_id' => $quiz->id,
                        'question_text' => $q['questionText'],
                        'question_text_ar' => $q['questionTextAr'] ?? null,
                        'type' => $q['type'] ?? 'mcq',
                        'options' => $q['options'] ?? [],
                        'correct_answer' => $q['correctAnswer'],
                        'points' => $q['points'] ?? 10,
                        'order' => $index,
                        'explanation' => $q['explanation'] ?? null,
                    ]);
                }
            }

            return $quiz;
        });

        $recorder->record('quiz.created', 'quiz', $quiz->id, $org->id, $request->user()->id, [], ['quizId' => $quiz->id], $request);

        return ApiResponse::success($request, $quiz->load(['questions', 'room', 'course']), status: 201);
    }

    public function show(Request $request, string $organization, string $quiz): JsonResponse
    {
        $model = $this->quiz($request, $quiz);
        $model->load(['questions', 'room', 'course', 'creator']);

        return ApiResponse::success($request, $model);
    }

    public function destroy(Request $request, string $organization, string $quiz, OperationRecorder $recorder): JsonResponse
    {
        $org = $this->organization($request);
        $model = $this->quiz($request, $quiz);
        $model->delete();

        $recorder->record('quiz.deleted', 'quiz', $model->id, $org->id, $request->user()->id, [], ['quizId' => $model->id], $request);

        return ApiResponse::success($request, ['deleted' => true]);
    }

    public function attempts(Request $request, string $organization, string $quiz): JsonResponse
    {
        $model = $this->quiz($request, $quiz);

        $attempts = QuizAttempt::query()
            ->with(['student:id,name,email'])
            ->where('quiz_id', $model->id)
            ->orderByDesc('created_at')
            ->paginate(min($request->integer('perPage', 50), 100));

        return ApiResponse::success($request, $attempts->items(), [
            'currentPage' => $attempts->currentPage(),
            'lastPage' => $attempts->lastPage(),
            'total' => $attempts->total(),
        ]);
    }

    // Student specific API
    public function studentIndex(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = $this->studentAccessibleQuizzes($user)
            ->with(['room:id,name', 'course:id,title,title_ar'])
            ->withCount('questions')
            ->when($request->filled('roomId'), fn ($q) => $q->where('room_id', $request->string('roomId')))
            ->when($request->filled('courseId'), fn ($q) => $q->where('course_id', $request->string('courseId')))
            ->orderByDesc('created_at');

        $quizzes = $query->paginate(min($request->integer('perPage', 50), 100));

        $quizIds = collect($quizzes->items())->pluck('id');
        $myAttempts = QuizAttempt::query()
            ->whereIn('quiz_id', $quizIds)
            ->where('student_id', $user->id)
            ->orderByDesc('percentage')
            ->get()
            ->groupBy('quiz_id');

        $data = collect($quizzes->items())->map(function (Quiz $quiz) use ($myAttempts) {
            $attempts = $myAttempts->get($quiz->id, collect());
            $array = $quiz->toArray();
            $array['attemptsCount'] = $attempts->count();
            $array['bestAttempt'] = $attempts->first();
            $array['canAttempt'] = $attempts->count() < $quiz->max_attempts;

            return $array;
        });

        return ApiResponse::success($request, $data, [
            'currentPage' => $quizzes->currentPage(),
            'lastPage' => $quizzes->lastPage(),
            'total' => $quizzes->total(),
        ]);
    }

    public function studentShow(Request $request, string $quiz): JsonResponse
    {
        $model = $this->studentAccessibleQuizzes($request->user())
            ->with(['room:id,name', 'course:id,title,title_ar'])
            ->find($quiz);

        if (! $model) {
            throw new ApiException('RESOURCE_NOT_FOUND', 'Quiz not found.', 404);
        }

        // Questions without exposing correct_answer and explanation to prevent cheating
        $questions = QuizQuestion::query()
            ->select(['id', 'quiz_id', 'question_text', 'question_text_ar', 'type', 'options', 'points', 'order'])
            ->where('quiz_id', $model->id)
            ->orderBy('order')
            ->get();

        $pastAttempts = QuizAttempt::query()
            ->where('quiz_id', $model->id)
            ->where('student_id', $request->user()->id)
            ->orderByDesc('created_at')
            ->get();

        $data = $model->toArray();
        $data['questions'] = $questions;
        $data['pastAttempts'] = $pastAttempts;
        $data['canAttempt'] = $pastAttempts->count() < $model->max_attempts;

        return ApiResponse::success($request, $data);
    }

    public function submitAttempt(Request $request, string $quiz, OperationRecorder $recorder): JsonResponse
    {
        $user = $request->user();
        $model = $this->studentAccessibleQuizzes($user)
            ->with('questions')
            ->find($quiz);

        if (! $model) {
            throw new ApiException('RESOURCE_NOT_FOUND', 'Quiz not found or not published.', 404);
        }

        $pastAttemptsCount = QuizAttempt::query()
            ->where('quiz_id', $model->id)
            ->where('student_id', $user->id)
            ->count();

        if ($pastAttemptsCount >= $model->max_attempts) {
            throw new ApiException('MAX_ATTEMPTS_REACHED', 'You have reached the maximum allowed attempts for this quiz.', 422);
        }

        $validated = $request->validate([
            'answers' => ['required', 'array'],
            'startedAt' => ['nullable', 'date'],
        ]);

        $submittedAnswers = $validated['answers'];
        $earnedPoints = 0;
        $totalPoints = 0;
        $gradedBreakdown = [];

        foreach ($model->questions as $question) {
            $totalPoints += $question->points;
            $userAns = $submittedAnswers[$question->id] ?? null;
            $isCorrect = $this->answersMatch(
                (string) $question->type,
                $userAns,
                $question->correct_answer,
            );

            if ($isCorrect) {
                $earnedPoints += $question->points;
            }

            $gradedBreakdown[] = [
                'questionId' => $question->id,
                'userAnswer' => $userAns,
                'correctAnswer' => $question->correct_answer,
                'isCorrect' => $isCorrect,
                'pointsEarned' => $isCorrect ? $question->points : 0,
                'maxPoints' => $question->points,
                'explanation' => $question->explanation,
            ];
        }

        $percentage = $totalPoints > 0 ? (int) round(($earnedPoints / $totalPoints) * 100) : 0;
        $passed = $percentage >= $model->passing_score;

        $attempt = QuizAttempt::query()->create([
            'organization_id' => $model->organization_id,
            'quiz_id' => $model->id,
            'student_id' => $user->id,
            'score' => $earnedPoints,
            'total_points' => $totalPoints,
            'percentage' => $percentage,
            'passed' => $passed,
            'answers' => $gradedBreakdown,
            'attempt_number' => $pastAttemptsCount + 1,
            'started_at' => $validated['startedAt'] ?? now()->subMinutes(min($model->duration_minutes, 10)),
            'completed_at' => now(),
        ]);

        $recorder->record('quiz.attempt_submitted', 'quiz_attempt', $attempt->id, $model->organization_id, $user->id, [], [
            'quizId' => $model->id,
            'score' => $earnedPoints,
            'percentage' => $percentage,
            'passed' => $passed,
        ], $request);

        return ApiResponse::success($request, [
            'attempt' => $attempt,
            'score' => $earnedPoints,
            'totalPoints' => $totalPoints,
            'percentage' => $percentage,
            'passed' => $passed,
            'passingScore' => $model->passing_score,
            'breakdown' => $gradedBreakdown,
        ], status: 201);
    }

    public function bulkImportQuestions(
        Request $request,
        string $organization,
        string $quiz,
        OperationRecorder $recorder,
    ): JsonResponse {
        $org = $this->organization($request);
        $model = $this->quiz($request, $quiz);

        $validated = $request->validate([
            'questions' => ['nullable', 'array'],
            'questions.*.questionText' => ['required_with:questions', 'string'],
            'questions.*.questionTextAr' => ['nullable', 'string'],
            'questions.*.type' => ['nullable', Rule::in(['mcq', 'true_false', 'short_answer'])],
            'questions.*.options' => ['nullable', 'array'],
            'questions.*.correctAnswer' => ['required_with:questions', 'string'],
            'questions.*.points' => ['nullable', 'integer', 'min:1'],
            'questions.*.explanation' => ['nullable', 'string'],
            'csvText' => ['nullable', 'string', 'max:500000'],
            'csv' => ['nullable', 'string', 'max:500000'],
        ]);

        $questionsToCreate = [];
        $rawCsv = $validated['csvText'] ?? $validated['csv'] ?? null;

        if (! empty($validated['questions'])) {
            $questionsToCreate = $validated['questions'];
        } elseif (! empty($rawCsv)) {
            $lines = explode("\n", str_replace(["\r\n", "\r"], "\n", (string) $rawCsv));
            foreach ($lines as $lineIndex => $line) {
                $line = trim($line);
                if ($line === '') {
                    continue;
                }
                $cols = str_getcsv($line);
                if ($lineIndex === 0 && (str_contains(mb_strtolower($cols[0]), 'question') || str_contains($cols[0], 'سؤال'))) {
                    continue;
                }
                if (count($cols) >= 3) {
                    $qText = trim($cols[0]);
                    $rawType = mb_strtolower(trim($cols[1]));
                    $type = in_array($rawType, ['true_false', 'tf', 'صح_خطأ', 'صح/خطأ'], true) ? 'true_false' : 'mcq';

                    if ($type === 'true_false') {
                        $opts = ['true', 'false'];
                        $ans = (isset($cols[2]) && in_array(mb_strtolower(trim($cols[2])), ['true', 'صح', '1', 't'], true)) ? 'true' : 'false';
                        $pts = isset($cols[3]) ? (int) $cols[3] : 10;
                        $exp = isset($cols[4]) ? trim($cols[4]) : null;
                    } else {
                        $optA = isset($cols[2]) ? trim($cols[2]) : '';
                        $optB = isset($cols[3]) ? trim($cols[3]) : '';
                        $optC = isset($cols[4]) ? trim($cols[4]) : '';
                        $optD = isset($cols[5]) ? trim($cols[5]) : '';
                        $opts = array_values(array_filter([$optA, $optB, $optC, $optD], fn ($o) => $o !== ''));
                        $ans = isset($cols[6]) ? trim($cols[6]) : ($opts[0] ?? 'A');
                        $pts = isset($cols[7]) ? (int) $cols[7] : 10;
                        $exp = isset($cols[8]) ? trim($cols[8]) : null;
                    }

                    $questionsToCreate[] = [
                        'questionText' => $qText,
                        'questionTextAr' => $qText,
                        'type' => $type,
                        'options' => $opts,
                        'correctAnswer' => $ans,
                        'points' => $pts > 0 ? $pts : 10,
                        'explanation' => $exp,
                    ];
                }
            }
        }

        if (empty($questionsToCreate)) {
            throw new ApiException('EMPTY_IMPORT', 'No valid questions found to import. Check format or data.', 422);
        }

        $currentMaxOrder = (int) $model->questions()->max('order');

        $created = DB::transaction(function () use ($model, $questionsToCreate, $currentMaxOrder) {
            $createdList = [];
            foreach ($questionsToCreate as $idx => $q) {
                $createdList[] = QuizQuestion::query()->create([
                    'quiz_id' => $model->id,
                    'question_text' => $q['questionText'],
                    'question_text_ar' => $q['questionTextAr'] ?? $q['questionText'],
                    'type' => $q['type'] ?? 'mcq',
                    'options' => $q['options'] ?? [],
                    'correct_answer' => $q['correctAnswer'],
                    'points' => $q['points'] ?? 10,
                    'order' => $currentMaxOrder + $idx + 1,
                    'explanation' => $q['explanation'] ?? null,
                ]);
            }

            return $createdList;
        });

        $recorder->record('quiz.questions_imported', 'quiz', $model->id, $org->id, $request->user()->id, [
            'count' => count($created),
        ], ['quizId' => $model->id], $request);

        return ApiResponse::success($request, [
            'importedCount' => count($created),
            'totalQuestions' => $model->questions()->count(),
            'quiz' => $model->fresh()->load('questions'),
        ], status: 201);
    }

    private function organization(Request $request): Organization
    {
        return $request->attributes->get('active_organization');
    }

    private function quiz(Request $request, string $id): Quiz
    {
        $quiz = Quiz::query()
            ->where('organization_id', $this->organization($request)->id)
            ->find($id);

        if (! $quiz) {
            throw new ApiException('RESOURCE_NOT_FOUND', 'Quiz not found.', 404);
        }

        return $quiz;
    }

    /**
     * Build the student-visible quiz query without leaking private tenant content.
     *
     * A quiz is available when the student belongs to its academy, has an active
     * course enrollment, or the quiz belongs to a verified public free course.
     */
    private function studentAccessibleQuizzes(User $user): Builder
    {
        return Quiz::query()
            ->where('is_published', true)
            ->where(function (Builder $query) use ($user): void {
                $query->whereHas('organization.memberships', function (Builder $membership) use ($user): void {
                    $membership
                        ->where('user_id', $user->id)
                        ->where('status', 'active');
                })->orWhereHas('course', function (Builder $course) use ($user): void {
                    $course->where(function (Builder $accessibleCourse) use ($user): void {
                        $accessibleCourse
                            ->whereHas('academyProfile', function (Builder $profile): void {
                                $profile
                                    ->where('is_public', true)
                                    ->where('verification_status', 'verified');
                            })
                            ->where('status', 'published')
                            ->whereRaw('COALESCE(discounted_price_minor, price_minor) = 0')
                            ->orWhereHas('enrollments', function (Builder $enrollment) use ($user): void {
                                $enrollment
                                    ->where('student_id', $user->id)
                                    ->whereIn('status', ['active', 'completed'])
                                    ->where(function (Builder $starts): void {
                                        $starts
                                            ->whereNull('access_starts_at')
                                            ->orWhere('access_starts_at', '<=', now());
                                    })
                                    ->where(function (Builder $ends): void {
                                        $ends
                                            ->whereNull('access_ends_at')
                                            ->orWhere('access_ends_at', '>=', now());
                                    });
                            });
                    });
                });
            });
    }

    private function answersMatch(string $type, mixed $submitted, mixed $expected): bool
    {
        if ($type === 'true_false') {
            return $this->normalizeBooleanAnswer($submitted) === $this->normalizeBooleanAnswer($expected);
        }

        if ($type !== 'short_answer') {
            return trim((string) $submitted) === trim((string) $expected);
        }

        return $this->normalizeArabicAnswer($submitted) === $this->normalizeArabicAnswer($expected);
    }

    private function normalizeBooleanAnswer(mixed $value): string
    {
        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }

        $normalized = mb_strtolower(trim((string) $value), 'UTF-8');

        return match ($normalized) {
            'true', '1', 't', 'yes', 'صح', 'صحيح' => 'true',
            'false', '0', 'f', 'no', 'خطأ', 'خطا' => 'false',
            default => $normalized,
        };
    }

    private function normalizeArabicAnswer(mixed $value): string
    {
        $answer = mb_strtolower(trim((string) $value), 'UTF-8');
        $answer = preg_replace('/[\x{064B}-\x{065F}\x{0670}\x{06D6}-\x{06ED}]/u', '', $answer) ?? $answer;
        $answer = str_replace(['أ', 'إ', 'آ', 'ٱ', 'ى', 'ـ'], ['ا', 'ا', 'ا', 'ا', 'ي', ''], $answer);
        $answer = preg_replace('/[^\p{L}\p{N}\s]/u', '', $answer) ?? $answer;

        return preg_replace('/\s+/u', ' ', $answer) ?? $answer;
    }
}
