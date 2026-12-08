<?php

namespace Tests\Feature;

use App\Domain\Tenancy\Enums\OrganizationRole;
use App\Models\Announcement;
use App\Models\Booking;
use App\Models\Course;
use App\Models\CourseBatch;
use App\Models\CourseEnrollment;
use App\Models\GuardianConsent;
use App\Models\Instructor;
use App\Models\LearningSession;
use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\OrganizationSubscription;
use App\Models\Permission;
use App\Models\Plan;
use App\Models\Quiz;
use App\Models\QuizQuestion;
use App\Models\Role;
use App\Models\Room;
use App\Models\User;
use Database\Seeders\AuthorizationSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase1SecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(AuthorizationSeeder::class);
        $this->seed(PlanSeeder::class);
    }

    public function test_sec_01_student_only_sees_enrolled_batch_live_meetings_in_organization(): void
    {
        [$org, $owner] = $this->createOrganizationWithRole(OrganizationRole::Owner->value);
        $student = $this->attachMember($org, OrganizationRole::Student->value);
        $otherInstructorUser = $this->attachMember($org, OrganizationRole::Instructor->value);

        $instructor = Instructor::query()->create([
            'organization_id' => $org->id,
            'user_id' => $otherInstructorUser->id,
            'name' => 'Dr. Instructor',
            'status' => 'active',
        ]);

        $room = Room::query()->create([
            'organization_id' => $org->id,
            'created_by' => $owner->id,
            'name' => 'Physics Room',
            'slug' => 'physics-room-'.Str::random(6),
            'status' => 'active',
        ]);

        $course = Course::query()->create([
            'organization_id' => $org->id,
            'instructor_id' => $instructor->id,
            'created_by' => $owner->id,
            'slug' => 'physics-101-'.Str::random(6),
            'title' => 'Physics 101',
            'delivery_type' => 'online',
            'status' => 'published',
            'price_minor' => 0,
            'currency' => 'EGP',
        ]);

        $enrolledBatch = CourseBatch::query()->create([
            'organization_id' => $org->id,
            'course_id' => $course->id,
            'room_id' => $room->id,
            'title' => 'Batch A',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addMonths(2)->toDateString(),
            'schedule' => [['day' => 'Sunday', 'startTime' => '18:00', 'endTime' => '20:00']],
            'delivery_type' => 'online',
            'status' => 'open',
            'capacity' => 30,
        ]);

        $privateBatch = CourseBatch::query()->create([
            'organization_id' => $org->id,
            'course_id' => $course->id,
            'room_id' => $room->id,
            'title' => 'Batch B (Unenrolled)',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addMonths(2)->toDateString(),
            'schedule' => [['day' => 'Monday', 'startTime' => '18:00', 'endTime' => '20:00']],
            'delivery_type' => 'online',
            'status' => 'open',
            'capacity' => 30,
        ]);

        $booking = Booking::query()->create([
            'organization_id' => $org->id,
            'course_id' => $course->id,
            'batch_id' => $enrolledBatch->id,
            'student_id' => $student->id,
            'student_name' => $student->name,
            'email' => $student->email,
            'phone' => '+201000000001',
            'terms_accepted' => true,
            'amount_minor' => 0,
            'currency' => 'EGP',
            'status' => 'confirmed',
            'payment_status' => 'paid',
        ]);

        CourseEnrollment::query()->create([
            'organization_id' => $org->id,
            'course_id' => $course->id,
            'batch_id' => $enrolledBatch->id,
            'booking_id' => $booking->id,
            'student_id' => $student->id,
            'status' => 'active',
            'access_starts_at' => now()->subDay(),
            'access_ends_at' => now()->addMonths(2),
        ]);

        $allowedSession = LearningSession::query()->create([
            'organization_id' => $org->id,
            'batch_id' => $enrolledBatch->id,
            'instructor_id' => $instructor->id,
            'created_by' => $owner->id,
            'title' => 'Allowed Batch Session',
            'starts_at' => now()->addHour(),
            'ends_at' => now()->addHours(2),
            'status' => 'scheduled',
            'meeting_provider' => 'zoom',
            'meeting_link' => 'https://zoom.us/j/allowed-batch',
            'meeting_passcode' => 'ALLOW123',
        ]);

        $forbiddenBatchSession = LearningSession::query()->create([
            'organization_id' => $org->id,
            'batch_id' => $privateBatch->id,
            'instructor_id' => $instructor->id,
            'created_by' => $owner->id,
            'title' => 'Private Batch Session',
            'starts_at' => now()->addHour(),
            'ends_at' => now()->addHours(2),
            'status' => 'scheduled',
            'meeting_provider' => 'zoom',
            'meeting_link' => 'https://zoom.us/j/private-batch',
            'meeting_passcode' => 'SECRET999',
        ]);

        $internalHostSession = LearningSession::query()->create([
            'organization_id' => $org->id,
            'batch_id' => null,
            'instructor_id' => null,
            'created_by' => $owner->id,
            'title' => 'Internal Staff Sync',
            'starts_at' => now()->addHour(),
            'ends_at' => now()->addHours(2),
            'status' => 'scheduled',
            'meeting_provider' => 'google_meet',
            'meeting_link' => 'https://meet.google.com/internal-sync',
        ]);

        // Student calling org-scoped meetings endpoint MUST ONLY receive enrolled batch session
        Sanctum::actingAs($student);
        $studentResp = $this->getJson("/api/v1/organizations/{$org->id}/meetings/upcoming");
        $studentResp->assertOk();
        $studentIds = collect($studentResp->json('data'))->pluck('id')->all();

        $this->assertContains($allowedSession->id, $studentIds);
        $this->assertNotContains($forbiddenBatchSession->id, $studentIds);
        $this->assertNotContains($internalHostSession->id, $studentIds);

        // Owner sees all organization meetings
        Sanctum::actingAs($owner);
        $ownerResp = $this->getJson("/api/v1/organizations/{$org->id}/meetings/upcoming");
        $ownerResp->assertOk();
        $ownerIds = collect($ownerResp->json('data'))->pluck('id')->all();

        $this->assertContains($allowedSession->id, $ownerIds);
        $this->assertContains($forbiddenBatchSession->id, $ownerIds);
        $this->assertContains($internalHostSession->id, $ownerIds);
    }

    public function test_sec_02_payment_reconciliation_blocks_students_and_get_mutations(): void
    {
        [$org, $owner] = $this->createOrganizationWithRole(OrganizationRole::Owner->value);
        $student = $this->attachMember($org, OrganizationRole::Student->value);

        // Student MUST be denied both implicit and explicit organization reconciliation
        Sanctum::actingAs($student);
        $this->getJson('/api/v1/payments/reconciliation')->assertForbidden();
        $this->getJson("/api/v1/payments/reconciliation?organization_id={$org->id}")->assertForbidden();
        $this->postJson('/api/v1/payments/reconciliation/fix', [
            'organization_id' => $org->id,
        ])->assertForbidden();

        // Owner can run read-only GET reconciliation, cannot mutate via GET auto_fix=true, and can run POST fix
        Sanctum::actingAs($owner);
        $this->getJson("/api/v1/payments/reconciliation?organization_id={$org->id}")->assertOk();
        $this->getJson("/api/v1/payments/reconciliation?organization_id={$org->id}&auto_fix=1")->assertStatus(405);
        $this->postJson('/api/v1/payments/reconciliation/fix', [
            'organization_id' => $org->id,
        ])->assertOk();
    }

    public function test_sec_03_guardian_consent_index_works_for_org_admin_and_isolates_tenants(): void
    {
        [$orgA, $ownerA] = $this->createOrganizationWithRole(OrganizationRole::Owner->value);
        [$orgB, $ownerB] = $this->createOrganizationWithRole(OrganizationRole::Owner->value);

        $guardian = User::factory()->create(['email_verified_at' => now()]);
        $studentA = $this->attachMember($orgA, OrganizationRole::Student->value);
        $studentB = $this->attachMember($orgB, OrganizationRole::Student->value);

        // Make ownerA also a student in orgB to ensure orgA admin role does NOT bleed into orgB
        $studentRole = Role::query()->where('name', OrganizationRole::Student->value)->firstOrFail();
        OrganizationMembership::query()->create([
            'organization_id' => $orgB->id,
            'user_id' => $ownerA->id,
            'role_id' => $studentRole->id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        $consentA = GuardianConsent::query()->create([
            'organization_id' => $orgA->id,
            'guardian_id' => $guardian->id,
            'student_id' => $studentA->id,
            'status' => 'approved',
            'terms_version' => 'v1.0',
            'verification_method' => 'otp',
            'consented_at' => now(),
            'expires_at' => now()->addYear(),
        ]);

        $consentB = GuardianConsent::query()->create([
            'organization_id' => $orgB->id,
            'guardian_id' => $guardian->id,
            'student_id' => $studentB->id,
            'status' => 'approved',
            'terms_version' => 'v1.0',
            'verification_method' => 'otp',
            'consented_at' => now(),
            'expires_at' => now()->addYear(),
        ]);

        Sanctum::actingAs($ownerA);

        // Previously threw 500 BadMethodCallException ($this->organization undefined)
        $indexResp = $this->getJson('/api/v1/guardian/consents');
        $indexResp->assertOk();
        $visibleIds = collect($indexResp->json('data'))->pluck('id')->all();
        $this->assertContains($consentA->id, $visibleIds);
        $this->assertNotContains($consentB->id, $visibleIds);

        // Explicit cross-tenant filter must be denied
        $this->getJson("/api/v1/guardian/consents?organization_id={$orgB->id}")->assertForbidden();

        // Direct show on orgB consent must be denied even though ownerA is a student in orgB
        $this->getJson("/api/v1/guardian/consents/{$consentB->id}")->assertForbidden();

        // OwnerB can view orgB consent
        Sanctum::actingAs($ownerB);
        $this->getJson("/api/v1/guardian/consents/{$consentB->id}")->assertOk();
    }

    public function test_sec_04_announcement_update_and_delete_require_distinct_permissions(): void
    {
        [$org, $owner] = $this->createOrganizationWithRole(OrganizationRole::Owner->value);

        // Custom role with announcements.create ONLY (no update or delete)
        $createOnlyRole = Role::query()->create([
            'name' => 'announcement_creator_only',
            'scope' => 'organization',
            'is_system' => false,
        ]);
        $createPerm = Permission::query()->where('name', 'announcements.create')->firstOrFail();
        $viewPerm = Permission::query()->where('name', 'announcements.view')->firstOrFail();
        $createOnlyRole->permissions()->sync([$createPerm->id, $viewPerm->id]);

        $creatorOnlyUser = User::factory()->create(['email_verified_at' => now()]);
        OrganizationMembership::query()->create([
            'organization_id' => $org->id,
            'user_id' => $creatorOnlyUser->id,
            'role_id' => $createOnlyRole->id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        $announcement = Announcement::query()->create([
            'organization_id' => $org->id,
            'created_by' => $owner->id,
            'title' => 'Initial Notice',
            'body' => 'Original body text',
            'audience' => 'organization',
            'published_at' => now(),
        ]);

        // Creator-only user CANNOT update or delete announcements
        Sanctum::actingAs($creatorOnlyUser);
        $this->patchJson("/api/v1/organizations/{$org->id}/announcements/{$announcement->id}", [
            'title' => 'Unauthorized Edit',
        ])->assertForbidden();

        $this->deleteJson("/api/v1/organizations/{$org->id}/announcements/{$announcement->id}")
            ->assertForbidden();

        // Owner with announcements.update & announcements.delete CAN update and delete
        Sanctum::actingAs($owner);
        $this->patchJson("/api/v1/organizations/{$org->id}/announcements/{$announcement->id}", [
            'title' => 'Authorized Edit',
        ])->assertOk();

        $this->deleteJson("/api/v1/organizations/{$org->id}/announcements/{$announcement->id}")
            ->assertOk();
    }

    public function test_true_false_quiz_grading_handles_mixed_case_answers(): void
    {
        [$org, $owner] = $this->createOrganizationWithRole(OrganizationRole::Owner->value);
        $student = $this->attachMember($org, OrganizationRole::Student->value);

        $quiz = Quiz::query()->create([
            'organization_id' => $org->id,
            'created_by' => $owner->id,
            'title' => 'Boolean Normalization Quiz',
            'duration_minutes' => 15,
            'passing_score' => 50,
            'max_attempts' => 2,
            'is_published' => true,
        ]);

        $qLegacy = QuizQuestion::query()->create([
            'quiz_id' => $quiz->id,
            'question_text' => 'Legacy capitalized True question',
            'type' => 'true_false',
            'options' => ['True', 'False'],
            'correct_answer' => 'True',
            'points' => 10,
            'order' => 1,
        ]);

        $qNormalized = QuizQuestion::query()->create([
            'quiz_id' => $quiz->id,
            'question_text' => 'Normalized lowercase false question',
            'type' => 'true_false',
            'options' => ['true', 'false'],
            'correct_answer' => 'false',
            'points' => 10,
            'order' => 2,
        ]);

        Sanctum::actingAs($student);
        $resp = $this->postJson("/api/v1/student/quizzes/{$quiz->id}/attempt", [
            'answers' => [
                $qLegacy->id => 'true',
                $qNormalized->id => 'False',
            ],
        ]);

        $resp->assertCreated()
            ->assertJsonPath('data.score', 20)
            ->assertJsonPath('data.percentage', 100)
            ->assertJsonPath('data.passed', true);
    }

    /**
     * @return array{0: Organization, 1: User}
     */
    private function createOrganizationWithRole(string $roleName): array
    {
        $org = Organization::query()->create([
            'name' => 'Test Org '.Str::random(6),
            'slug' => 'test-org-'.Str::lower(Str::random(8)),
            'type' => 'academy',
            'status' => 'active',
        ]);

        $plan = Plan::query()->where('code', 'growth')->firstOrFail();
        OrganizationSubscription::query()->create([
            'organization_id' => $org->id,
            'plan_id' => $plan->id,
            'status' => 'trial',
            'billing_interval' => 'monthly',
            'trial_ends_at' => now()->addDays(14),
            'current_period_starts_at' => now(),
            'current_period_ends_at' => now()->addDays(14),
        ]);

        $user = $this->attachMember($org, $roleName);

        return [$org, $user];
    }

    private function attachMember(Organization $org, string $roleName): User
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $role = Role::query()->whereNull('organization_id')->where('name', $roleName)->firstOrFail();

        OrganizationMembership::query()->create([
            'organization_id' => $org->id,
            'user_id' => $user->id,
            'role_id' => $role->id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        return $user;
    }
}
