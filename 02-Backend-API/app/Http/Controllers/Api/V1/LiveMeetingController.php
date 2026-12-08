<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\GuardianStudentLink;
use App\Models\Instructor;
use App\Models\LearningSession;
use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\User;
use App\Services\Operations\OperationRecorder;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class LiveMeetingController extends Controller
{
    /** @var list<string> */
    private const ORG_MEETING_MANAGER_ROLES = [
        'organization_owner',
        'organization_admin',
        'staff',
    ];

    public function schedule(Request $request, OperationRecorder $recorder): JsonResponse
    {
        $org = $this->organization($request);
        $user = $request->user();
        $isOrgWideManager = $user->isSuperAdmin() || $this->isOrganizationMeetingManager($request, $user, $org->id);

        $validated = $request->validate([
            'title' => ['required', 'string', 'min:3', 'max:255'],
            'titleAr' => ['nullable', 'string', 'max:255'],
            'batchId' => [
                'nullable',
                'uuid',
                Rule::exists('course_batches', 'id')->where('organization_id', $org->id),
            ],
            'instructorId' => ['nullable', 'uuid'],
            'startsAt' => ['required', 'date'],
            'endsAt' => ['required', 'date', 'after:startsAt'],
            'meetingProvider' => ['required', 'string', 'in:zoom,google_meet,custom'],
            'meetingLink' => ['required', 'url', 'max:1000'],
            'meetingId' => ['nullable', 'string', 'max:100'],
            'meetingPasscode' => ['nullable', 'string', 'max:50'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $meetingId = $validated['meetingId'] ?? null;
        $passcode = $validated['meetingPasscode'] ?? null;
        $link = $validated['meetingLink'];

        // Resolve Instructor model belonging to this organization
        $instructorId = null;
        if (! empty($validated['instructorId'])) {
            $instructor = Instructor::query()
                ->where('organization_id', $org->id)
                ->where('id', $validated['instructorId'])
                ->first();
            if (! $instructor) {
                throw new ApiException('INVALID_INSTRUCTOR', 'The specified instructor was not found in this organization.', 422);
            }
            if (! $isOrgWideManager && $instructor->user_id !== $user->id) {
                throw new ApiException('FORBIDDEN', 'Instructors can only schedule meetings for themselves.', 403);
            }
            $instructorId = $instructor->id;
        } else {
            $instructor = Instructor::query()
                ->where('organization_id', $org->id)
                ->where('user_id', $user->id)
                ->first();
            $instructorId = $instructor?->id;
        }

        $session = LearningSession::query()->create([
            'organization_id' => $org->id,
            'batch_id' => $validated['batchId'] ?? null,
            'instructor_id' => $instructorId,
            'created_by' => $user->id,
            'title' => $validated['title'],
            'title_ar' => $validated['titleAr'] ?? $validated['title'],
            'starts_at' => $validated['startsAt'],
            'ends_at' => $validated['endsAt'],
            'status' => 'scheduled',
            'notes' => $validated['notes'] ?? null,
            'meeting_provider' => $validated['meetingProvider'],
            'meeting_link' => $link,
            'meeting_id' => $meetingId,
            'meeting_passcode' => $passcode,
        ]);

        $recorder->record('meeting.scheduled', 'learning_session', $session->id, $org->id, $user->id, [], [
            'meetingProvider' => $validated['meetingProvider'],
            'startsAt' => $session->starts_at->toIso8601String(),
        ], $request);

        return ApiResponse::success($request, $session, status: 201);
    }

    public function upcoming(Request $request): JsonResponse
    {
        $user = $request->user();
        $isSuperAdmin = $user->isSuperAdmin();
        $org = $request->attributes->get('active_organization');

        $query = LearningSession::query()
            ->with(['batch:id,title,title_ar,course_id', 'batch.course:id,title,title_ar'])
            ->withCount('attendanceRecords')
            ->whereNotNull('meeting_link')
            ->where('ends_at', '>=', $request->string('scope')->toString() === 'all'
                ? now()->subDays(90)
                : now()->subHours(2));

        $isOrgWideManager = false;

        if ($org instanceof Organization) {
            $org = $this->organization($request);
            $query->where('organization_id', $org->id);
            $isOrgWideManager = $isSuperAdmin || $this->isOrganizationMeetingManager($request, $user, $org->id);

            if (! $isOrgWideManager) {
                $instructorIds = Instructor::query()
                    ->where('organization_id', $org->id)
                    ->where('user_id', $user->id)
                    ->pluck('id');

                $linkedStudentIds = GuardianStudentLink::query()
                    ->where('organization_id', $org->id)
                    ->where('guardian_id', $user->id)
                    ->where('status', 'active')
                    ->pluck('student_id');

                $accessibleStudentIds = collect([$user->id])
                    ->merge($linkedStudentIds)
                    ->unique()
                    ->values();

                $query->where(function ($sub) use ($user, $instructorIds, $accessibleStudentIds): void {
                    if ($instructorIds->isNotEmpty()) {
                        $sub->whereIn('instructor_id', $instructorIds)
                            ->orWhere('created_by', $user->id);
                    } else {
                        $sub->where('created_by', $user->id);
                    }

                    $sub->orWhereHas('batch.enrollments', function ($enrollmentQuery) use ($accessibleStudentIds): void {
                        $enrollmentQuery->whereIn('student_id', $accessibleStudentIds)
                            ->where('status', 'active');
                    });
                });
            }
        } elseif (! $isSuperAdmin) {
            $activeOrgIds = $user->organizationMemberships()
                ->where('status', 'active')
                ->pluck('organization_id');

            if ($activeOrgIds->isEmpty()) {
                return ApiResponse::success($request, []);
            }

            $managedOrgIds = $user->organizationMemberships()
                ->where('status', 'active')
                ->whereHas('role', function ($roleQuery): void {
                    $roleQuery->whereIn('name', self::ORG_MEETING_MANAGER_ROLES);
                })
                ->pluck('organization_id');

            $userInstructorIds = Instructor::query()
                ->whereIn('organization_id', $activeOrgIds)
                ->where('user_id', $user->id)
                ->pluck('id');

            $linkedStudentIds = GuardianStudentLink::query()
                ->whereIn('organization_id', $activeOrgIds)
                ->where('guardian_id', $user->id)
                ->where('status', 'active')
                ->pluck('student_id');

            $accessibleStudentIds = collect([$user->id])
                ->merge($linkedStudentIds)
                ->unique()
                ->values();

            $query->whereIn('organization_id', $activeOrgIds)
                ->where(function ($sub) use ($user, $managedOrgIds, $userInstructorIds, $accessibleStudentIds): void {
                    $sub->where('created_by', $user->id);

                    if ($managedOrgIds->isNotEmpty()) {
                        $sub->orWhereIn('organization_id', $managedOrgIds);
                    }

                    if ($userInstructorIds->isNotEmpty()) {
                        $sub->orWhereIn('instructor_id', $userInstructorIds);
                    }

                    $sub->orWhereHas('batch.enrollments', function ($enrollmentQuery) use ($accessibleStudentIds): void {
                        $enrollmentQuery->whereIn('student_id', $accessibleStudentIds)
                            ->where('status', 'active');
                    });
                });
        }

        if (! $isOrgWideManager && ! $isSuperAdmin) {
            $query->with(['attendanceRecords' => function ($attendanceQuery) use ($user): void {
                $attendanceQuery->where('student_id', $user->id)->select([
                    'id',
                    'session_id',
                    'student_id',
                    'status',
                    'marked_at',
                ]);
            }]);
        }

        $items = $query->orderByDesc('starts_at')->take(50)->get()->map(function (LearningSession $session): LearningSession {
            $attendance = $session->relationLoaded('attendanceRecords')
                ? $session->attendanceRecords->first()
                : null;
            $session->setAttribute('attendanceStatus', $attendance?->status);
            $session->setAttribute('attendanceCount', $session->attendance_records_count);
            $session->unsetRelation('attendanceRecords');

            return $session;
        });

        return ApiResponse::success($request, $items);
    }

    private function isOrganizationMeetingManager(Request $request, User $user, string $organizationId): bool
    {
        $membership = $request->attributes->get('organization_membership');
        if ($membership instanceof OrganizationMembership
            && $membership->organization_id === $organizationId
            && $membership->status === 'active') {
            $roleName = $membership->role?->name;

            return is_string($roleName) && in_array($roleName, self::ORG_MEETING_MANAGER_ROLES, true);
        }

        return $user->hasRole(self::ORG_MEETING_MANAGER_ROLES, $organizationId);
    }

    private function organization(Request $request): Organization
    {
        $org = $request->attributes->get('active_organization');
        if (! $org && $request->route('organization')) {
            $orgParam = $request->route('organization');
            $org = $orgParam instanceof Organization ? $orgParam : Organization::query()->where('id', $orgParam)->orWhere('slug', $orgParam)->first();
        }
        if (! $org && $request->header('X-Organization-Id')) {
            $org = Organization::query()->find($request->header('X-Organization-Id'));
        }
        if (! $org) {
            throw new ApiException('UNAUTHORIZED', 'Organization context required.', 403);
        }

        // Verify caller membership in the resolved organization (unless platform super_admin)
        $user = $request->user();
        if ($user && ! $user->isSuperAdmin()) {
            $hasMembership = $user->organizationMemberships()
                ->where('organization_id', $org->id)
                ->where('status', 'active')
                ->exists();

            if (! $hasMembership) {
                throw new ApiException('TENANT_ACCESS_DENIED', 'You do not have access to this organization.', 403);
            }
        }

        return $org;
    }
}
