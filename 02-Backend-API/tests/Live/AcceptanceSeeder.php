<?php

namespace Tests\Live;

use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\OrganizationSubscription;
use App\Models\Plan;
use App\Models\Role;
use App\Models\User;
use App\Services\Provisioning\WesamGrammarAcademyProvisioner;
use App\Services\Provisioning\WesamGrammarAcademyPublisher;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

final class AcceptanceSeeder extends Seeder
{
    /** Seed identities and workspaces only. Business transactions belong to the browser. */
    public function run(): void
    {
        $connection = DB::connection();
        if (! app()->environment('acceptance')
            || $connection->getDriverName() !== 'pgsql'
            || $connection->getConfig('host') !== '127.0.0.1'
            || $connection->getDatabaseName() !== 'ain_acceptance'
            || User::withTrashed()->exists()
            || Organization::withTrashed()->exists()) {
            throw new RuntimeException('Requires an empty local acceptance database.');
        }

        $password = (string) getenv('AIN_LIVE_PASSWORD');
        if (strlen($password) < 20) {
            throw new RuntimeException('Generate a temporary AIN_LIVE_PASSWORD.');
        }

        DB::transaction(function () use ($password): void {
            $this->identity('super', $password);
            $plan = Plan::where('code', 'pro')->firstOrFail();

            foreach ([
                'north' => [
                    'owner' => 'organization_owner',
                    'admin' => 'organization_admin',
                    'teacher' => 'instructor',
                    'staff' => 'staff',
                    'student' => 'student',
                    'guardian' => 'guardian',
                ],
                'south' => ['second' => 'organization_owner'],
                'company' => ['corporate' => 'organization_admin', 'employee' => 'member'],
            ] as $slug => $members) {
                $org = Organization::create([
                    'slug' => 'qa-'.$slug,
                    'name' => 'QA '.ucfirst($slug),
                    'type' => $slug === 'company' ? 'company' : 'academy',
                    'status' => 'active',
                    'locale' => 'en',
                    'timezone' => 'Africa/Cairo',
                ]);
                OrganizationSubscription::create([
                    'organization_id' => $org->id,
                    'plan_id' => $plan->id,
                    'status' => 'active',
                    'billing_interval' => 'monthly',
                    'current_period_starts_at' => now(),
                    'current_period_ends_at' => now()->addMonth(),
                ]);
                foreach ($members as $alias => $role) {
                    OrganizationMembership::create([
                        'organization_id' => $org->id,
                        'user_id' => $this->identity($alias, $password)->id,
                        'role_id' => Role::whereNull('organization_id')->where('scope', 'organization')
                            ->where('name', $role)->firstOrFail()->id,
                        'status' => 'active',
                        'joined_at' => now(),
                    ]);
                }
            }

            app(WesamGrammarAcademyProvisioner::class)->provision('solo@ain.test', $password, false, false);
            app(WesamGrammarAcademyPublisher::class)->publish();
        });
    }

    private function identity(string $alias, string $password): User
    {
        return User::forceCreate([
            'name' => 'QA '.ucfirst($alias),
            'email' => $alias.'@ain.test',
            'password' => Hash::make($password),
            'platform_role' => $alias === 'super' ? 'super_admin' : null,
            'status' => 'active',
            'email_verified_at' => now(),
        ]);
    }
}
