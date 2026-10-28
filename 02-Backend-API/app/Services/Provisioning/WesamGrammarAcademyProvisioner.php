<?php

namespace App\Services\Provisioning;

use App\Domain\Marketplace\Enums\CourseStatus;
use App\Domain\Tenancy\Enums\OrganizationRole;
use App\Models\AcademyProfile;
use App\Models\Course;
use App\Models\CourseBatch;
use App\Models\CourseLesson;
use App\Models\CourseModule;
use App\Models\Instructor;
use App\Models\LessonTemplate;
use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\OrganizationSubscription;
use App\Models\Plan;
use App\Models\QuestionBankCategory;
use App\Models\Quiz;
use App\Models\QuizQuestion;
use App\Models\Role;
use App\Models\Room;
use App\Models\User;
use App\Services\Operations\OperationRecorder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class WesamGrammarAcademyProvisioner
{
    public const SLUG = 'wesam-nahw';

    /**
     * Provision or reconcile Ms. Wesam's production academy.
     *
     * @return array<string, mixed>
     */
    public function provision(
        string $email,
        ?string $temporaryPassword,
        bool $rotatePassword = false,
        bool $forcePasswordChange = true,
    ): array {
        return DB::transaction(function () use ($email, $temporaryPassword, $rotatePassword, $forcePasswordChange): array {
            $existingOrganization = Organization::query()
                ->where('slug', self::SLUG)
                ->first();
            $defaultSettings = [
                'workspace_mode' => 'solo_instructor',
                'marketplace_enabled' => false,
                'setup_mode' => true,
                'country' => 'EG',
                'currency' => 'EGP',
                'default_direction' => 'rtl',
                'secondary_locale' => 'en',
                'subject' => 'Arabic Language',
                'specialization' => 'Arabic Grammar / النحو',
                'english_name' => 'Wesam Arabic Grammar Academy',
                'instructor_display_name' => 'أ. وسام',
                'tagline' => 'النحو ببساطة… من الفهم إلى الإتقان',
                'onboarding' => [
                    'academy_ready' => true,
                    'course_ready' => true,
                    'modules_ready' => true,
                    'room_ready' => true,
                    'first_lesson_added' => false,
                    'first_file_uploaded' => false,
                    'batch_scheduled' => false,
                    'course_published' => false,
                ],
            ];
            $organization = Organization::query()->updateOrCreate(
                ['slug' => self::SLUG],
                [
                    'name' => 'أكاديمية النحو مع الأستاذة وسام',
                    'type' => 'academy',
                    'status' => 'active',
                    'brand_color' => '#123B67',
                    'bio' => 'النحو ببساطة… من الفهم إلى الإتقان',
                    'locale' => 'ar',
                    'timezone' => 'Africa/Cairo',
                    'settings' => array_replace_recursive(
                        $defaultSettings,
                        $existingOrganization?->settings ?? [],
                    ),
                ],
            );

            $existingProfile = AcademyProfile::query()
                ->where('organization_id', $organization->id)
                ->first();
            $profile = AcademyProfile::query()->updateOrCreate(
                ['organization_id' => $organization->id],
                [
                    'slug' => self::SLUG,
                    'public_name' => 'Wesam Arabic Grammar Academy',
                    'public_name_ar' => 'أكاديمية النحو مع الأستاذة وسام',
                    'description' => 'A private Arabic grammar academy prepared for content setup.',
                    'description_ar' => 'منصة تعليمية متخصصة في تبسيط النحو العربي وتقديمه بطريقة عملية وتفاعلية تساعد الطلاب على الفهم والتطبيق والتدرج من الأساسيات حتى المستويات المتقدمة.',
                    'phone' => null,
                    'email' => null,
                    'website' => null,
                    'location' => null,
                    'branches' => [],
                    'delivery_methods' => $existingProfile?->delivery_methods ?? ['online'],
                    'is_public' => $existingProfile?->is_public ?? false,
                    'verification_status' => $existingProfile?->verification_status ?? 'verified',
                    'verified_at' => $existingProfile?->verified_at ?? now(),
                ],
            );

            $user = User::query()->where('normalized_email', mb_strtolower(trim($email)))->first();
            if (! $user) {
                $user = new User;
            }

            $userAttributes = [
                'name' => 'الأستاذة وسام',
                'email' => mb_strtolower(trim($email)),
                'status' => 'active',
                'platform_role' => null,
                'email_verified_at' => now(),
                'locale' => 'ar',
                'timezone' => 'Africa/Cairo',
            ];
            if (! $user->exists || $rotatePassword) {
                if ($temporaryPassword === null) {
                    throw new \InvalidArgumentException('A temporary password is required for a new account or password rotation.');
                }
                $userAttributes['password'] = Hash::make($temporaryPassword);
                $userAttributes['must_change_password'] = $forcePasswordChange;
            }
            $user->forceFill($userAttributes)->save();

            $ownerRole = Role::query()->where('name', OrganizationRole::Owner->value)
                ->whereNull('organization_id')->firstOrFail();
            OrganizationMembership::query()->updateOrCreate(
                ['organization_id' => $organization->id, 'user_id' => $user->id],
                ['role_id' => $ownerRole->id, 'status' => 'active', 'joined_at' => now()],
            );

            $instructor = Instructor::query()->updateOrCreate(
                ['organization_id' => $organization->id, 'user_id' => $user->id],
                [
                    'name' => 'Ms. Wesam',
                    'name_ar' => 'الأستاذة وسام',
                    'bio_ar' => 'متخصصة في تدريس النحو واللغة العربية.',
                    'specialties' => ['النحو', 'اللغة العربية'],
                    'social_links' => [],
                    'status' => 'active',
                ],
            );

            $plan = Plan::query()->where('code', 'pilot')->first()
                ?? Plan::query()->where('code', 'growth')->firstOrFail();
            OrganizationSubscription::query()->updateOrCreate(
                ['organization_id' => $organization->id],
                [
                    'plan_id' => $plan->id,
                    'status' => 'active',
                    'billing_interval' => 'monthly',
                    'activation_note' => 'Private content-setup workspace for the first production academy.',
                    'current_period_starts_at' => now(),
                    'current_period_ends_at' => now()->addYear(),
                    'trial_ends_at' => null,
                ],
            );

            $existingCourse = Course::query()
                ->where('organization_id', $organization->id)
                ->where('slug', 'nahw-from-foundations-to-mastery')
                ->first();
            $course = Course::query()->updateOrCreate(
                ['organization_id' => $organization->id, 'slug' => 'nahw-from-foundations-to-mastery'],
                [
                    'academy_profile_id' => $profile->id,
                    'instructor_id' => $instructor->id,
                    'created_by' => $user->id,
                    'title' => 'Arabic Grammar — From Foundations to Mastery',
                    'title_ar' => 'النحو من البداية إلى الاحتراف',
                    'short_description' => 'A structured Arabic grammar journey from first principles to advanced text analysis.',
                    'short_description_ar' => 'رحلة تفاعلية متدرجة من أساسيات النحو إلى تحليل النص والكتابة بوعي.',
                    'description' => 'A professional self-paced Arabic grammar program combining concise explanations, visual syntax maps, immediate practice, adaptive assessments, and applied text-analysis projects.',
                    'description_ar' => 'برنامج احترافي متدرج لتعلّم النحو العربي، يجمع بين الشرح المركز والخرائط التركيبية والتدريب الفوري والاختبارات التشخيصية ومشروعات تحليل النص؛ لينتقل الطالب من فهم القاعدة إلى استخدامها بثقة في القراءة والكتابة.',
                    'cover_path' => '/images/courses/wesam-nahw-journey.jpg',
                    'education_level' => 'all_levels',
                    'subject' => 'Arabic Language / النحو',
                    'delivery_type' => $existingCourse?->delivery_type ?? 'online',
                    'price_minor' => $existingCourse?->price_minor ?? 0,
                    'currency' => 'EGP',
                    'learning_outcomes' => [
                        'تمييز أقسام الكلمة وبناء الجملة الاسمية والفعلية.',
                        'تحديد الوظيفة الإعرابية والعلامة الأصلية أو الفرعية بدقة.',
                        'تحليل أثر النواسخ والتوابع والمنصوبات داخل السياق.',
                        'اكتشاف الأخطاء النحوية وتصحيحها مع تفسير السبب.',
                        'تحليل فقرة قصيرة وتحريرها بلغة عربية سليمة.',
                    ],
                    'requirements' => [
                        'إجادة القراءة والكتابة العربية الأساسية.',
                        'لا يشترط دراسة سابقة للنحو؛ يحدد اختبار البداية نقطة الانطلاق.',
                    ],
                    'duration' => '12 أسبوعًا مرنًا',
                    'sessions_count' => 70,
                    'status' => $existingCourse?->status ?? 'draft',
                    'published_at' => $existingCourse?->published_at,
                    'completion_policy' => [
                        'require_lessons_completion' => true,
                        'minimum_lesson_completion_percentage' => 80,
                        'require_assignments' => false,
                        'require_all_required_assignments' => false,
                        'require_quizzes' => true,
                        'minimum_quiz_score' => 60,
                        'require_attendance' => false,
                        'minimum_attendance_percentage' => 0,
                        'certificate_enabled' => true,
                    ],
                ],
            );

            $outline = $this->courseOutline();
            $curriculumStatus = $course->status === CourseStatus::Published ? 'published' : 'draft';
            foreach ($outline as $moduleIndex => $definition) {
                $module = CourseModule::query()->updateOrCreate(
                    ['organization_id' => $organization->id, 'course_id' => $course->id, 'sort_order' => $moduleIndex + 1],
                    [
                        'title' => $definition['title'],
                        'title_ar' => $definition['title'],
                        'description' => $definition['description'],
                        'status' => $curriculumStatus,
                    ],
                );
                foreach ($definition['topics'] as $topicIndex => $topic) {
                    $lesson = CourseLesson::query()
                        ->where('course_module_id', $module->id)
                        ->where('sort_order', $topicIndex + 1)
                        ->first();
                    $isStructural = ! $lesson
                        || $lesson->type === 'placeholder'
                        || (bool) ($lesson->metadata['structural_placeholder'] ?? false);
                    $isProvisionedLesson = $lesson
                        && (int) $lesson->created_by === (int) $user->id
                        && $lesson->content_item_id === null
                        && $lesson->title_ar === $topic
                        && isset($lesson->metadata['learning_objective'], $lesson->metadata['lesson_flow']);
                    if ($isStructural || $isProvisionedLesson) {
                        $generatedMetadata = $this->lessonMetadata($definition, $topic, $moduleIndex, $topicIndex);
                        $lessonMetadata = array_replace_recursive($generatedMetadata, $lesson?->metadata ?? []);
                        CourseLesson::query()->updateOrCreate(
                            ['course_module_id' => $module->id, 'sort_order' => $topicIndex + 1],
                            [
                                'organization_id' => $organization->id,
                                'course_id' => $course->id,
                                'created_by' => $user->id,
                                'title' => $topic,
                                'title_ar' => $topic,
                                'type' => $this->lessonType($moduleIndex, $topicIndex),
                                'status' => $curriculumStatus,
                                'template_sections' => ['الهدف', 'تهيئة', 'الشرح', 'أمثلة محلولة', 'تدريب فوري', 'الخلاصة'],
                                'metadata' => $lessonMetadata,
                                'published_at' => $curriculumStatus === 'published' ? now() : null,
                            ],
                        );
                    }
                }

                CourseLesson::query()
                    ->where('course_module_id', $module->id)
                    ->where('sort_order', '>', count($definition['topics']))
                    ->get()
                    ->filter(fn (CourseLesson $lesson): bool => $lesson->type === 'placeholder'
                        || (bool) ($lesson->metadata['structural_placeholder'] ?? false))
                    ->each->delete();
            }

            LessonTemplate::query()->updateOrCreate(
                ['organization_id' => $organization->id, 'name' => 'قالب درس النحو'],
                [
                    'locale' => 'ar',
                    'sections' => ['عنوان الدرس', 'شرح مبسط', 'القاعدة', 'أمثلة', 'ملحوظات مهمة', 'أخطاء شائعة', 'تدريب سريع', 'واجب', 'اختبار قصير'],
                    'is_default' => true,
                ],
            );
            $this->provisionQuestionBankCategories($organization);

            $room = Room::query()->updateOrCreate(
                ['organization_id' => $organization->id, 'slug' => 'nahw-academy-room'],
                [
                    'created_by' => $user->id,
                    'name' => 'غرفة أكاديمية النحو',
                    'description' => 'الغرفة الرقمية للكورس الرئيسي.',
                    'access_type' => 'private',
                    'status' => 'active',
                    'settings' => [
                        'course_id' => $course->id,
                        'instructor_id' => $instructor->id,
                        'navigation' => ['الرئيسية', 'الدروس', 'الملفات', 'التدريبات', 'الواجبات', 'الاختبارات', 'الإعلانات', 'الطلاب', 'التقدم'],
                    ],
                ],
            );

            $existingBatch = CourseBatch::query()
                ->where('organization_id', $organization->id)
                ->where('course_id', $course->id)
                ->where('title', 'الدفعة الأولى')
                ->first();
            $batch = CourseBatch::query()->updateOrCreate(
                ['organization_id' => $organization->id, 'course_id' => $course->id, 'title' => 'الدفعة الأولى'],
                [
                    'room_id' => $room->id,
                    'title_ar' => 'الدفعة الأولى',
                    'start_date' => $existingBatch?->start_date,
                    'end_date' => $existingBatch?->end_date,
                    'schedule' => $existingBatch?->schedule,
                    'delivery_type' => $existingBatch?->delivery_type ?? 'online',
                    'capacity' => $existingBatch?->capacity,
                    'reserved_seats' => $existingBatch?->reserved_seats ?? 0,
                    'confirmed_seats' => $existingBatch?->confirmed_seats ?? 0,
                    'status' => $existingBatch?->status ?? 'draft',
                ],
            );
            $practiceQuizCount = $this->provisionPracticeQuizzes($organization, $course, $room, $user);

            app(OperationRecorder::class)->record(
                'academy.wesam.provisioned',
                'organization',
                $organization->id,
                $organization->id,
                $user->id,
                [
                    'slug' => self::SLUG,
                    'marketplaceEnabled' => (bool) ($organization->settings['marketplace_enabled'] ?? false),
                ],
                ['courseId' => $course->id, 'roomId' => $room->id, 'batchId' => $batch->id],
            );

            return [
                'organizationId' => $organization->id,
                'academy' => $organization->name,
                'slug' => $organization->slug,
                'email' => $user->email,
                'courseId' => $course->id,
                'course' => $course->title_ar,
                'modules' => count($outline),
                'lessons' => array_sum(array_map(fn (array $item): int => count($item['topics']), $outline)),
                'practiceQuizzes' => $practiceQuizCount,
                'room' => $room->name,
                'batch' => $batch->title,
                'marketplaceEnabled' => (bool) ($organization->settings['marketplace_enabled'] ?? false),
                'mustChangePassword' => (bool) $user->must_change_password,
            ];
        });
    }

    /**
     * @return array<int, array{
     *     title: string,
     *     description: string,
     *     difficulty: string,
     *     examples: array<int, string>,
     *     topics: array<int, string>
     * }>
     */
    private function courseOutline(): array
    {
        return [
            $this->module('ما النحو؟', 'نفهم وظيفة النحو وعلاقته بالمعنى قبل حفظ المصطلحات.', 'تأسيسي', ['العلمُ نورٌ', 'قرأَ الطالبُ'], ['حكاية النحو', 'المعنى والحركة', 'اختبار البداية']),
            $this->module('أقسام الكلمة', 'نميز الاسم والفعل والحرف من العلامات والسياق.', 'تأسيسي', ['كتبَ الطالبُ في الدفترِ', 'المدرسةُ واسعةٌ'], ['تعرف إلى الاسم', 'رحلة الفعل', 'الحروف التي تربط الكلام', 'لعبة التصنيف']),
            $this->module('علامات الاسم والفعل', 'نستخدم العلامات اللفظية والدلالية للتحقق من نوع الكلمة.', 'تأسيسي', ['الطالبُ', 'سيكتبُ', 'اكتبْ'], ['علامات الاسم', 'علامات الفعل', 'اكتشف نوع الكلمة']),
            $this->module('المفرد والمثنى والجمع', 'نربط العدد ببنية الكلمة وعلاماتها الإعرابية.', 'تأسيسي', ['طالبٌ، طالبانِ، طلابٌ', 'معلمةٌ، معلمتانِ، معلماتٌ'], ['المفرد والمثنى', 'أنواع الجمع', 'تحدي التحويل']),
            $this->module('المعرفة والنكرة', 'نميز الاسم المحدد من غير المحدد وأثر ذلك في التركيب.', 'تأسيسي', ['كتابٌ، الكتابُ', 'هذا الطالبُ'], ['النكرة', 'أنواع المعرفة', 'تطبيق على نص قصير']),
            $this->module('الجملة الاسمية', 'نحدد المبتدأ والخبر وأنواع الخبر من خلال المعنى.', 'مبتدئ', ['العلمُ نورٌ', 'الكتابُ فوقَ الطاولةِ'], ['فكرة الجملة الاسمية', 'المبتدأ والخبر', 'أنواع الخبر', 'ابنِ جملتك']),
            $this->module('الجملة الفعلية', 'نحلل الفعل والفاعل والمفعول به في سياقات متنوعة.', 'مبتدئ', ['قرأَ محمدٌ الكتابَ', 'زرعَ الفلاحُ الأرضَ'], ['الفعل', 'الفاعل', 'المفعول به', 'رتّب الجملة']),
            $this->module('الضمائر', 'نفهم الإحالة ونستخدم الضمائر المنفصلة والمتصلة بدقة.', 'مبتدئ', ['أنا أتعلمُ', 'كتابُه مفيدٌ'], ['الضمائر المنفصلة', 'الضمائر المتصلة', 'استبدل الاسم']),
            $this->module('حروف الجر', 'نكتشف معنى حرف الجر وأثره في الاسم الذي يليه.', 'مبتدئ', ['ذهبتُ إلى المدرسةِ', 'مررتُ بالحديقةِ'], ['أشهر حروف الجر', 'الاسم المجرور', 'اختر الحرف المناسب']),
            $this->module('المضاف والمضاف إليه', 'نحلل تركيب الإضافة ونميزه عن الوصف وغيره.', 'مبتدئ', ['كتابُ الطالبِ', 'بابُ المدرسةِ'], ['فكرة الإضافة', 'علامة المضاف إليه', 'حلّل التركيب']),
            $this->module('خريطة الإعراب', 'نتبع خطوات ثابتة: النوع ثم الموقع ثم الحكم ثم العلامة.', 'متوسط', ['محمدٌ فاعل مرفوع بالضمة', 'الكتابَ مفعول به منصوب بالفتحة'], ['خطوات الإعراب الأربع', 'المعرب والمبني', 'تدريب موجّه']),
            $this->module('علامات الإعراب', 'نميز العلامات الأصلية والفرعية ونربطها بنوع الكلمة.', 'متوسط', ['حضر الطالبانِ', 'سلّمتُ على المعلمينَ'], ['الرفع والنصب', 'الجر والجزم', 'اختر الحركة']),
            $this->module('معمل إعراب الجملة', 'نطبق الخريطة على جمل اسمية وفعلية ومختلطة.', 'متوسط', ['قرأَ الطالبُ الكتابَ', 'السماءُ لونُها صافٍ'], ['الجملة الاسمية', 'الجملة الفعلية', 'جمل مختلطة', 'تحدي المعمل']),
            $this->module('اكتشف الخطأ', 'نصحح الأخطاء مع تفسير العلاقة بين الحركة والمعنى.', 'متوسط', ['إنَّ العلمَ نورٌ', 'كان الطالبُ مجتهدًا'], ['أخطاء شائعة', 'صحح الجملة', 'محرر النص الصغير']),
            $this->module('مشروع الإعراب الوسيط', 'نحلل نصًا قصيرًا ونقارن الأداء باختبار البداية.', 'متوسط', ['العلمُ طريقُ التقدمِ', 'يقرأُ الطالبُ كلَّ يومٍ'], ['مراجعة الخريطة', 'حلّل النص', 'الاختبار المرحلي', 'تقرير المهارات']),
            $this->module('النواسخ بعمق', 'نقارن أثر كان وإن وظن في ركني الجملة.', 'متقدم', ['كان الجوُّ معتدلًا', 'إنَّ العلمَ نورٌ'], ['خريطة النواسخ', 'كان وأخواتها', 'إن وأخواتها', 'ظن وأخواتها']),
            $this->module('التوابع والعلاقات', 'نكتشف النعت والعطف والتوكيد والبدل من العلاقة داخل التركيب.', 'متقدم', ['حضر الطالبُ المجتهدُ', 'جاء أخوك محمدٌ'], ['النعت', 'العطف', 'التوكيد', 'البدل']),
            $this->module('المنصوبات', 'نميز الحال والتمييز والمفاعيل من أسئلة المعنى.', 'متقدم', ['عاد المسافرُ مسرورًا', 'سافرتُ طلبًا للعلمِ'], ['الحال والتمييز', 'المفعول المطلق', 'المفعول لأجله', 'المفعول فيه']),
            $this->module('الجمل المركبة', 'نحلل الروابط والإحالة ومحل الجملة داخل فقرة.', 'متقدم', ['أقبل الطالبُ وهو يبتسمُ', 'علمتُ أنَّ الصدقَ نجاةٌ'], ['الجملة الكبرى والصغرى', 'الروابط والإحالة', 'محل الجملة من الإعراب', 'تحليل فقرة']),
            $this->module('تحرير النص والإتقان', 'نستخدم النحو في تصحيح النص وتحسين الأسلوب وبناء الحجة.', 'إتقان', ['صحح الفقرة وفسّر تعديلاتك', 'أعد كتابة الجملة بأسلوب أوضح'], ['عيادة الأخطاء', 'تحسين الأسلوب', 'مشروع تحليل نص', 'اختبار الإتقان']),
        ];
    }

    /**
     * @param  array<int, string>  $examples
     * @param  array<int, string>  $topics
     * @return array{title: string, description: string, difficulty: string, examples: array<int, string>, topics: array<int, string>}
     */
    private function module(
        string $title,
        string $description,
        string $difficulty,
        array $examples,
        array $topics,
    ): array {
        return compact('title', 'description', 'difficulty', 'examples', 'topics');
    }

    /**
     * @param  array{title: string, description: string, difficulty: string, examples: array<int, string>, topics: array<int, string>}  $module
     * @return array<string, mixed>
     */
    private function lessonMetadata(array $module, string $topic, int $moduleIndex, int $topicIndex): array
    {
        $metadata = [
            'managed_by' => 'wesam_grammar_academy_provisioner',
            'managed_version' => 2,
            'structural_placeholder' => false,
            'difficulty' => $module['difficulty'],
            'estimated_minutes' => 12 + (($topicIndex % 3) * 3),
            'learning_objective' => "أن يفهم الطالب {$topic} ويطبقه في جملة جديدة مع تفسير السبب.",
            'explanation' => $module['description'],
            'examples' => $module['examples'],
            'lesson_flow' => ['تهيئة قصيرة', 'شرح بصري', 'أمثلة محلولة', 'تدريب فوري', 'بطاقة خروج'],
            'quick_practice' => [
                "حدّد موضع {$topic} في مثال من اختيارك.",
                "اكتب جملة تطبق {$topic} ثم فسّر العلامة أو العلاقة.",
            ],
            'artwork' => $module['difficulty'] === 'متقدم' || $module['difficulty'] === 'إتقان'
                ? '/images/courses/wesam-nahw-parsing-lab.webp'
                : '/images/courses/wesam-nahw-mastery-map.webp',
        ];

        if ($moduleIndex < 4) {
            $resourceBase = '/resources/nahw/';
            $metadata['learning_experience'] = [
                'sequence' => ['شاهد الملخص', 'اقرأ الدليل', 'حل التدريب', 'اجتز اختبار الوحدة'],
                'completion_threshold' => 85,
                'quiz_required' => true,
            ];
            $metadata['resources'] = [
                [
                    'title' => 'دليل التأسيس في النحو',
                    'type' => 'pdf',
                    'url' => $resourceBase.'wesam-nahw-foundations-study-guide.pdf',
                    'pages' => 8,
                ],
                [
                    'title' => 'كتاب تدريبات التأسيس',
                    'type' => 'pdf',
                    'url' => $resourceBase.'wesam-nahw-foundations-workbook.pdf',
                    'pages' => 9,
                ],
            ];
        }

        if ($moduleIndex < 4 && $topicIndex === 0) {
            $videoSlugs = ['01-why-grammar', '02-word-types', '03-noun-verb-signs', '04-number-forms'];
            $metadata['video'] = [
                'url' => '/resources/nahw/'.$videoSlugs[$moduleIndex].'.mp4',
                'poster' => $metadata['artwork'],
                'duration_seconds' => 16,
                'completion_threshold' => 85,
                'allow_download' => false,
                'original_course_asset' => true,
                'has_audio' => false,
            ];
        }

        return $metadata;
    }

    private function lessonType(int $moduleIndex, int $topicIndex): string
    {
        if ($moduleIndex >= 4) {
            return 'written';
        }

        return match ($topicIndex) {
            0 => 'video',
            1 => 'pdf',
            default => 'exercise',
        };
    }

    private function provisionQuestionBankCategories(Organization $organization): void
    {
        $groups = [
            'question_type' => ['اختيار من متعدد', 'صح أو خطأ', 'اختر الإجابة الصحيحة', 'أعرب', 'أكمل', 'صحح الخطأ', 'حدد نوع الكلمة', 'حدد الموقع الإعرابي'],
            'practice_level' => ['تأسيسي', 'مبتدئ', 'متوسط', 'متقدم', 'إتقان'],
            'practice_topic' => ['أقسام الكلام', 'المثنى والجمع', 'الجملة الاسمية', 'الجملة الفعلية', 'الجر والإضافة', 'الإعراب', 'النواسخ', 'التوابع', 'المنصوبات', 'تحرير النص'],
        ];

        foreach ($groups as $kind => $items) {
            foreach ($items as $index => $name) {
                QuestionBankCategory::query()->updateOrCreate(
                    ['organization_id' => $organization->id, 'kind' => $kind, 'code' => $kind.'_'.($index + 1)],
                    ['name' => $name, 'name_ar' => $name, 'sort_order' => $index + 1, 'active' => true],
                );
            }
        }
    }

    private function provisionPracticeQuizzes(
        Organization $organization,
        Course $course,
        Room $room,
        User $owner,
    ): int {
        $definitions = $this->practiceQuizDefinitions();

        foreach ($definitions as $definition) {
            $quiz = Quiz::query()->updateOrCreate(
                [
                    'organization_id' => $organization->id,
                    'course_id' => $course->id,
                    'title_ar' => $definition['title'],
                ],
                [
                    'room_id' => $room->id,
                    'created_by' => $owner->id,
                    'title' => $definition['title'],
                    'description' => $definition['description'],
                    'duration_minutes' => $definition['duration'],
                    'passing_score' => $definition['passingScore'] ?? 70,
                    'max_attempts' => $definition['maxAttempts'] ?? 5,
                    'is_published' => true,
                ],
            );

            foreach ($definition['questions'] as $index => $question) {
                QuizQuestion::query()->updateOrCreate(
                    ['quiz_id' => $quiz->id, 'order' => $index + 1],
                    [
                        'question_text' => $question['prompt'],
                        'question_text_ar' => $question['prompt'],
                        'type' => $question['type'],
                        'options' => $question['options'],
                        'correct_answer' => $question['answer'],
                        'points' => 10,
                        'explanation' => $question['explanation'],
                    ],
                );
            }

            $quiz->questions()->where('order', '>', count($definition['questions']))->delete();
        }

        return count($definitions);
    }

    /**
     * @return array<int, array{
     *     title: string,
     *     description: string,
     *     duration: int,
     *     passingScore?: int,
     *     maxAttempts?: int,
     *     questions: array<int, array{
     *         prompt: string,
     *         type: string,
     *         options: array<int, array{id: string, text: string}>,
     *         answer: string,
     *         explanation: string
     *     }>
     * }>
     */
    private function practiceQuizDefinitions(): array
    {
        return [
            [
                'title' => 'تدريب أقسام الكلمة',
                'description' => 'تدريب تأسيسي مجاني لتمييز الاسم والفعل والحرف مع تصحيح وشرح فوري.',
                'duration' => 6,
                'questions' => [
                    $this->practiceQuestion('ما نوع كلمة «كتبَ» في جملة: كتبَ الطالبُ الدرسَ؟', ['اسم', 'فعل ماضٍ', 'حرف'], 'B', '«كتبَ» تدل على حدث وقع في الزمن الماضي، ولذلك هي فعل ماضٍ.'),
                    $this->practiceQuestion('أيُّ الكلمات الآتية حرف جر؟', ['في', 'كتاب', 'يقرأ'], 'A', '«في» حرف جر يربط الكلمات ويُكسب الجملة معنى الظرفية.'),
                    $this->practiceQuestion('أيُّ الكلمات تقبل دخول «الـ» عليها؟', ['مدرسة', 'ذهبَ', 'من'], 'A', 'دخول «الـ» من علامات الاسم، فنقول: المدرسة.'),
                    $this->practiceQuestion('كلمة «يكتبُ» فعل مضارع لأنها تدل على حدث يقع الآن أو في المستقبل.', ['صحيح', 'خطأ'], 'A', 'الفعل المضارع يدل غالبًا على حدث يقع في الحال أو الاستقبال.', 'true_false'),
                    $this->practiceQuestion('ما نوع كلمة «إلى» في جملة: ذهبتُ إلى المدرسة؟', ['حرف جر', 'اسم', 'فعل'], 'A', '«إلى» حرف جر، والاسم الذي بعدها يكون مجرورًا.'),
                    $this->practiceQuestion('الحرف يدل على معنى كامل مستقل حتى إذا جاء وحده.', ['صحيح', 'خطأ'], 'B', 'الحرف يظهر معناه عند دخوله في تركيب مع كلمات أخرى.', 'true_false'),
                ],
            ],
            [
                'title' => 'تدريب المبتدأ والخبر',
                'description' => 'تدريب مجاني على ركني الجملة الاسمية وأنواع الخبر وعلامات الرفع.',
                'duration' => 7,
                'questions' => [
                    $this->practiceQuestion('ما المبتدأ في جملة: السماءُ صافيةٌ؟', ['السماءُ', 'صافيةٌ', 'الجملة كلها'], 'A', '«السماءُ» الاسم الذي بدأنا به الحديث، ولذلك هي المبتدأ.'),
                    $this->practiceQuestion('ما الخبر في جملة: الطالبُ مجتهدٌ؟', ['الطالبُ', 'مجتهدٌ', 'لا يوجد خبر'], 'B', '«مجتهدٌ» أكملت المعنى وأخبرتنا عن الطالب، فهي الخبر.'),
                    $this->practiceQuestion('المبتدأ والخبر في الأصل مرفوعان.', ['صحيح', 'خطأ'], 'A', 'الأصل أن المبتدأ والخبر مرفوعان ما لم يدخل على الجملة ناسخ.', 'true_false'),
                    $this->practiceQuestion('ما نوع الخبر في جملة: الكتابُ فوقَ الطاولةِ؟', ['مفرد', 'جملة فعلية', 'شبه جملة'], 'C', '«فوقَ الطاولةِ» ظرف ومضاف إليه، وشبه الجملة في محل رفع خبر.'),
                    $this->practiceQuestion('ما الخبر في جملة: الأمانةُ فضيلةٌ؟', ['الأمانةُ', 'فضيلةٌ', 'لا يوجد خبر'], 'B', '«فضيلةٌ» هي التي تممت معنى المبتدأ «الأمانةُ».'),
                    $this->practiceQuestion('علامة رفع المبتدأ في جملة «الطالبانِ حاضرانِ» هي:', ['الضمة', 'الألف', 'الواو'], 'B', '«الطالبانِ» مبتدأ مرفوع بالألف لأنه مثنى.'),
                ],
            ],
            [
                'title' => 'تدريب الإعراب الأساسي',
                'description' => 'تدريب مجاني على تحديد وظيفة الكلمة وحكمها وعلامة إعرابها.',
                'duration' => 8,
                'questions' => [
                    $this->practiceQuestion('ما إعراب «محمدٌ» في جملة: قرأَ محمدٌ الكتابَ؟', ['مبتدأ مرفوع', 'فاعل مرفوع', 'مفعول به منصوب'], 'B', 'محمد هو الذي قام بفعل القراءة، فهو فاعل مرفوع بالضمة.'),
                    $this->practiceQuestion('ما إعراب «الكتابَ» في الجملة نفسها؟', ['فاعل مرفوع', 'مفعول به منصوب', 'اسم مجرور'], 'B', 'وقع فعل القراءة على الكتاب، ولذلك هو مفعول به منصوب بالفتحة.'),
                    $this->practiceQuestion('ما إعراب «الطالبِ» في جملة: مررتُ بالطالبِ؟', ['اسم مجرور', 'فاعل', 'خبر'], 'A', 'دخل حرف الجر الباء على «الطالبِ»، فأصبح اسمًا مجرورًا بالكسرة.'),
                    $this->practiceQuestion('الفتحة هي علامة النصب الأصلية.', ['صحيح', 'خطأ'], 'A', 'الفتحة هي علامة النصب الأصلية في الاسم المفرد وجمع التكسير.', 'true_false'),
                    $this->practiceQuestion('ما الموقع الإعرابي لكلمة «العلمَ» في جملة: إنَّ العلمَ نورٌ؟', ['اسم إنَّ منصوب', 'خبر إنَّ مرفوع', 'فاعل مرفوع'], 'A', '«إنَّ» تنصب المبتدأ ويسمى اسمها، وترفع الخبر ويسمى خبرها.'),
                    $this->practiceQuestion('أي ترتيب يساعدك على الإعراب بطريقة صحيحة؟', ['العلامة ثم المعنى فقط', 'نوع الكلمة ثم موقعها ثم حكمها ثم علامتها', 'حفظ آخر الكلمة دون فهم'], 'B', 'الإعراب السليم يبدأ بالفهم وتحديد الوظيفة قبل اختيار العلامة.'),
                ],
            ],
            [
                'title' => 'تدريب النواسخ',
                'description' => 'تدريب متقدم على المقارنة بين كان وإن وظن وتحديد أثر الناسخ بدقة.',
                'duration' => 9,
                'questions' => [
                    $this->practiceQuestion('ما إعراب «الجوُّ» في جملة: كان الجوُّ معتدلًا؟', ['اسم كان مرفوع', 'خبر كان منصوب', 'فاعل مرفوع'], 'A', 'دخلت كان على الجملة الاسمية فبقي المبتدأ مرفوعًا وسُمّي اسم كان.'),
                    $this->practiceQuestion('أي ضبط صحيح لجملة دخلت عليها إنَّ؟', ['إنَّ العلمُ نورًا', 'إنَّ العلمَ نورٌ', 'إنَّ العلمَ نورًا'], 'B', 'إنَّ تنصب اسمها «العلمَ» وترفع خبرها «نورٌ».'),
                    $this->practiceQuestion('خبر كان منصوب، وخبر إنَّ مرفوع.', ['صحيح', 'خطأ'], 'A', 'يختلف أثر المجموعتين في الاسم والخبر، وهذه المقارنة مفتاح ضبطهما.', 'true_false'),
                    $this->practiceQuestion('في «ظننتُ الطريقَ قريبًا» تعرب «قريبًا»:', ['حالًا', 'مفعولًا به ثانيًا', 'خبرًا مرفوعًا'], 'B', 'ظن تنصب مفعولين أصلهما المبتدأ والخبر: الطريقُ قريبٌ.'),
                    $this->practiceQuestion('أي جملة تحتوي خبرًا شبه جملة لناسخ؟', ['كان الطالبُ في الفصلِ', 'إنَّ الطالبَ مجتهدٌ', 'صار الماءُ ثلجًا'], 'A', '«في الفصل» جار ومجرور في محل نصب خبر كان.'),
                    $this->practiceQuestion('ما اسم إنَّ في جملة: إنَّ الصدقَ نجاةٌ؟', ['إنَّ', 'الصدقَ', 'نجاةٌ'], 'B', '«الصدقَ» اسم إنَّ منصوب بالفتحة.'),
                ],
            ],
            [
                'title' => 'تدريب التحليل المتقدم',
                'description' => 'تدريب إتقان يربط المعنى بالتركيب في التوابع والمنصوبات والجمل المركبة.',
                'duration' => 10,
                'questions' => [
                    $this->practiceQuestion('ما إعراب «مسرعًا» في: دخلَ الطالبُ مسرعًا؟', ['حال منصوب', 'مفعول به', 'نعت مرفوع'], 'A', '«مسرعًا» تبين هيئة الطالب وقت الدخول، فهي حال منصوب.'),
                    $this->practiceQuestion('ما نوع التابع في: حضر الطالبُ المجتهدُ؟', ['نعت', 'بدل', 'توكيد'], 'A', '«المجتهد» وصف للطالب وتبعه في الرفع والتعريف، فهو نعت.'),
                    $this->practiceQuestion('ما وظيفة «طلبًا» في: سافرتُ طلبًا للعلم؟', ['مفعول لأجله', 'مفعول مطلق', 'تمييز'], 'A', '«طلبًا» تبيّن سبب السفر، ولذلك هي مفعول لأجله منصوب.'),
                    $this->practiceQuestion('يتبع النعت منعوته في الإعراب والتعريف والتنكير والعدد والجنس.', ['صحيح', 'خطأ'], 'A', 'المطابقة من أهم علامات اكتشاف النعت داخل الجملة.', 'true_false'),
                    $this->practiceQuestion('في «ازداد الطالبُ علمًا» تعرب «علمًا»:', ['تمييزًا', 'حالًا', 'مفعولًا به'], 'A', '«علمًا» تزيل الإبهام عن الزيادة، فهي تمييز منصوب.'),
                    $this->practiceQuestion('ما نوع التابع في: جاء أخوك محمدٌ؟', ['بدل', 'نعت', 'توكيد'], 'A', '«محمد» يوضح المقصود من «أخوك» ويمكن أن يحل محله، فيعرب بدلًا مرفوعًا.'),
                ],
            ],
            [
                'title' => 'تدريب المثنى والجمع',
                'description' => 'تدريب متوسط على العلامات الفرعية للمثنى وجمعي المذكر والمؤنث السالمين.',
                'duration' => 8,
                'passingScore' => 70,
                'questions' => [
                    $this->practiceQuestion('علامة رفع «الطالبانِ» في: الطالبانِ مجتهدانِ هي:', ['الضمة', 'الألف', 'الياء'], 'B', 'المثنى يرفع بالألف.'),
                    $this->practiceQuestion('اختر الضبط الصحيح: شاهدتُ ____ في المعمل.', ['المهندسانِ', 'المهندسَيْنِ', 'المهندسونَ'], 'B', 'الكلمة مفعول به منصوب، والمثنى ينصب بالياء.'),
                    $this->practiceQuestion('ما علامة رفع «المعلمونَ» في: حضر المعلمونَ؟', ['الواو', 'الألف', 'الضمة'], 'A', 'جمع المذكر السالم يرفع بالواو.'),
                    $this->practiceQuestion('جمع المؤنث السالم يُنصب بالكسرة نيابةً عن الفتحة.', ['صحيح', 'خطأ'], 'A', 'هذه علامة فرعية مميزة لجمع المؤنث السالم.', 'true_false'),
                    $this->practiceQuestion('ما الإعراب الأدق لـ«المعلماتِ» في: كرّمتُ المعلماتِ؟', ['فاعل مرفوع', 'مفعول به منصوب بالكسرة', 'اسم مجرور بالكسرة'], 'B', 'وقع التكريم على المعلمات، فهي مفعول به منصوب بالكسرة.'),
                    $this->practiceQuestion('ما علامة جر جمع المذكر السالم؟', ['الضمة', 'الفتحة', 'الياء'], 'C', 'جمع المذكر السالم ينصب ويجر بالياء.'),
                ],
            ],
            [
                'title' => 'تدريب الجملة الفعلية',
                'description' => 'تدريب متوسط على الفعل والفاعل والمفعول به ونائب الفاعل.',
                'duration' => 9,
                'passingScore' => 70,
                'questions' => [
                    $this->practiceQuestion('ما الفاعل في: شرحَ المعلمُ الدرسَ؟', ['شرحَ', 'المعلمُ', 'الدرسَ'], 'B', 'المعلم هو الذي قام بفعل الشرح.'),
                    $this->practiceQuestion('ما المفعول به في: حفظَ الطالبُ القصيدةَ؟', ['الطالبُ', 'القصيدةَ', 'حفظَ'], 'B', 'وقع فعل الحفظ على القصيدة.'),
                    $this->practiceQuestion('قد تتكون الجملة الفعلية من فعل وفاعل فقط إذا كان الفعل لازمًا.', ['صحيح', 'خطأ'], 'A', 'الفعل اللازم يكتفي بفاعله.', 'true_false'),
                    $this->practiceQuestion('في «كُتِبَ الدرسُ» تعرب «الدرسُ»:', ['فاعلًا', 'نائب فاعل', 'مفعولًا به'], 'B', 'عند بناء الفعل للمجهول ينوب المفعول به عن الفاعل فيُرفع.'),
                    $this->practiceQuestion('أي جملة تحتوي فعلًا لازمًا؟', ['نامَ الطفلُ', 'قرأَ الطالبُ الكتابَ', 'فتحَ الحارسُ البابَ'], 'A', 'فعل النوم اكتفى بالفاعل.'),
                    $this->practiceQuestion('ما وظيفة «الأرضَ» في: زرعَ الفلاحُ الأرضَ؟', ['فاعل', 'مفعول به منصوب', 'اسم مجرور'], 'B', 'الأرض هي التي وقع عليها فعل الزراعة.'),
                ],
            ],
            [
                'title' => 'تدريب الجر والإضافة',
                'description' => 'تدريب متوسط يميز الاسم المجرور بحرف الجر من المضاف إليه.',
                'duration' => 9,
                'passingScore' => 75,
                'questions' => [
                    $this->practiceQuestion('ما سبب جر «الحديقةِ» في: جلستُ في الحديقةِ؟', ['الإضافة', 'حرف الجر', 'التبعية'], 'B', 'سبق الاسم حرف الجر «في».'),
                    $this->practiceQuestion('ما إعراب «الطالبِ» في: كتابُ الطالبِ جديدٌ؟', ['مضاف إليه مجرور', 'نعت مجرور', 'مفعول به'], 'A', 'التركيب إضافة والطالب مضاف إليه مجرور.'),
                    $this->practiceQuestion('يقبل المضاف دخول أل والتنوين دائمًا.', ['صحيح', 'خطأ'], 'B', 'المضاف لا يقبل التنوين ولا تدخل عليه أل إذا كان تعريفه بالمضاف إليه.', 'true_false'),
                    $this->practiceQuestion('أي تركيب إضافة؟', ['البيتُ الكبيرُ', 'بابُ البيتِ', 'في البيتِ'], 'B', '«باب» مضاف و«البيت» مضاف إليه.'),
                    $this->practiceQuestion('في «مررتُ بمعلمي المدرسةِ» علامة جر «معلمي» هي:', ['الكسرة', 'الياء', 'الفتحة'], 'B', 'جمع المذكر السالم يجر بالياء وحذفت النون للإضافة.'),
                    $this->practiceQuestion('ما إعراب «العلمِ» في: طالبُ العلمِ مجتهدٌ؟', ['مضاف إليه مجرور', 'مفعول به', 'نعت'], 'A', '«طالب العلم» تركيب إضافي.'),
                ],
            ],
            [
                'title' => 'تدريب التوابع',
                'description' => 'تدريب متقدم على النعت والعطف والتوكيد والبدل بعلاقاتها الدلالية.',
                'duration' => 10,
                'passingScore' => 75,
                'maxAttempts' => 4,
                'questions' => [
                    $this->practiceQuestion('ما نوع التابع في: قرأتُ الكتابَ المفيدَ؟', ['نعت', 'بدل', 'توكيد'], 'A', '«المفيد» وصف للكتاب ووافقه في التعريف والنصب.'),
                    $this->practiceQuestion('ما نوع التابع في: حضر المديرُ والموظفونَ؟', ['عطف', 'نعت', 'بدل'], 'A', 'الواو حرف عطف والموظفون معطوف مرفوع.'),
                    $this->practiceQuestion('ما نوع التابع في: نجح الطلابُ كلُّهم؟', ['توكيد معنوي', 'بدل', 'نعت'], 'A', '«كلهم» تؤكد شمول الحكم لجميع الطلاب.'),
                    $this->practiceQuestion('يتبع البدل المبدل منه في الإعراب ويمكن أن يحل محله غالبًا.', ['صحيح', 'خطأ'], 'A', 'هذه خاصية أساسية تساعد على تمييز البدل.', 'true_false'),
                    $this->practiceQuestion('في «أعجبني الشاعرُ شعرُه» تعرب «شعرُه»:', ['بدل اشتمال', 'بدل بعض من كل', 'نعت'], 'A', 'الشعر معنى يشتمل عليه الشاعر وليس جزءًا ماديًا منه.'),
                    $this->practiceQuestion('ما نوع التابع في: قرأتُ القصةَ نصفَها؟', ['بدل بعض من كل', 'نعت', 'توكيد'], 'A', 'النصف جزء حقيقي من القصة واتصل به ضمير يعود إليها.'),
                ],
            ],
            [
                'title' => 'تدريب تحرير النص',
                'description' => 'تقييم إتقان لتصحيح فقرة مركبة وربط التعديل بالمعنى والعلاقة النحوية.',
                'duration' => 12,
                'passingScore' => 80,
                'maxAttempts' => 3,
                'questions' => [
                    $this->practiceQuestion('اختر الجملة المضبوطة:', ['إنَّ الطالبُ مجتهدًا', 'إنَّ الطالبَ مجتهدٌ', 'إنَّ الطالبَ مجتهدًا'], 'B', 'إنَّ تنصب الاسم وترفع الخبر.'),
                    $this->practiceQuestion('اختر التصحيح الأنسب: كان المعلمونَ حاضرونَ.', ['كان المعلمونَ حاضرينَ', 'كان المعلمينَ حاضرونَ', 'كان المعلمينَ حاضرينَ'], 'A', 'اسم كان مرفوع بالواو وخبرها منصوب بالياء.'),
                    $this->practiceQuestion('في «عاد الطفلُ مبتسمًا» لماذا نصبت «مبتسمًا»؟', ['لأنها مفعول به', 'لأنها حال تبين الهيئة', 'لأنها خبر'], 'B', 'الحال وصف نكرة منصوب يبين هيئة صاحبه وقت وقوع الفعل.'),
                    $this->practiceQuestion('سلامة العلامة الإعرابية تكفي للحكم بأن الجملة جيدة الأسلوب والمعنى.', ['صحيح', 'خطأ'], 'B', 'قد تصح العلامات بينما يضعف المعنى بسبب الإحالة أو الترتيب.', 'true_false'),
                    $this->practiceQuestion('أي تعديل يزيل غموض الضمير في: قابل أحمدُ خالدًا بعد خروجه؟', ['قابل أحمد خالدًا بعد الخروج', 'بعد خروج أحمد، قابل خالدًا', 'قابل أحمدُ خالدًا سريعًا'], 'B', 'التصريح بمرجع الضمير يزيل احتمال عودته إلى أكثر من اسم.'),
                    $this->practiceQuestion('صحح الكلمة الأخيرة: صار الماءُ ثلجٌ.', ['ثلجٌ', 'ثلجًا', 'ثلجٍ'], 'B', 'خبر صار منصوب بالفتحة.'),
                ],
            ],
        ];
    }

    /**
     * @param  array<int, string>  $options
     * @return array{prompt: string, type: string, options: array<int, array{id: string, text: string}>, answer: string, explanation: string}
     */
    private function practiceQuestion(
        string $prompt,
        array $options,
        string $answer,
        string $explanation,
        string $type = 'mcq',
    ): array {
        return [
            'prompt' => $prompt,
            'type' => $type,
            'options' => array_map(
                fn (string $option, int $index): array => ['id' => chr(65 + $index), 'text' => $option],
                $options,
                array_keys($options),
            ),
            'answer' => $answer,
            'explanation' => $explanation,
        ];
    }
}
