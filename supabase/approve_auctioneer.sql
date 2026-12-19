-- Run as the project administrator after role_security.sql.
-- Replace the email with a trusted, confirmed Supabase Auth account.
-- An existing team owner keeps their team and cannot be promoted here.
DO $$
DECLARE
  approved_email TEXT := 'replace-me@example.invalid';
BEGIN
  INSERT INTO public.psl_user_roles(user_id, role, display_name, auctioneer_approved)
    SELECT id, 'admin', 'Auctioneer', true FROM auth.users
    WHERE lower(email) = lower(trim(approved_email))
      AND email_confirmed_at IS NOT NULL AND deleted_at IS NULL
  ON CONFLICT (user_id) DO UPDATE SET auctioneer_approved = true
    WHERE psl_user_roles.role = 'admin';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Check the email, email confirmation and existing team membership';
  END IF;
END;
$$;
