-- Check only the disposable, newly seeded Actions database after browser submissions.
BEGIN READ ONLY;
DO $$
BEGIN
    IF current_database() <> 'ain_acceptance' THEN
        RAISE EXCEPTION 'Unexpected acceptance target';
    END IF;
    IF (SELECT count(*) FROM organizations) <> 5 OR
       (SELECT count(*) FROM workspace_invitations) <> 3 OR
       NOT EXISTS (SELECT FROM workspace_invitations WHERE email LIKE 'director-%@ain.test') OR
       NOT EXISTS (SELECT FROM workspace_invitations WHERE email LIKE 'instructor-%@ain.test') OR
       NOT EXISTS (SELECT FROM workspace_invitations WHERE email LIKE 'colleague-%@ain.test') OR
       (SELECT count(*) FROM courses WHERE title LIKE 'Grammar review %' AND status = 'draft') <> 2 OR
       NOT EXISTS (SELECT FROM course_batches WHERE title LIKE 'Evening group %') OR
       NOT EXISTS (SELECT FROM learning_sessions WHERE title LIKE 'Syntax seminar %') OR
       NOT EXISTS (SELECT FROM course_lessons WHERE title LIKE 'Sentence structure %' AND status = 'published') OR
       NOT EXISTS (SELECT FROM course_enrollments WHERE status = 'active') THEN
        RAISE EXCEPTION 'Missing organization or learning write';
    END IF;
    IF NOT EXISTS (SELECT FROM assignment_submissions s JOIN users u ON s.student_id = u.id
                   WHERE u.email = 'student@ain.test' AND s.score = 93 AND s.status = 'graded') OR
       NOT EXISTS (SELECT FROM quiz_attempts q JOIN users u ON q.student_id = u.id
                   WHERE u.email = 'student@ain.test' AND q.percentage = 100 AND q.passed) OR
       NOT EXISTS (SELECT FROM tasks t JOIN users u ON t.assigned_to = u.id JOIN organizations o ON o.id = t.organization_id
                   WHERE u.email = 'employee@ain.test' AND o.slug = 'qa-company') OR
       NOT EXISTS (SELECT FROM announcements WHERE title LIKE 'Team bulletin %' AND published_at IS NOT NULL) THEN
        RAISE EXCEPTION 'Missing grading, employee assignment or bulletin';
    END IF;
END
$$;
COMMIT;
