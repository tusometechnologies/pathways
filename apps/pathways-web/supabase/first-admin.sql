-- Make an existing login the first Admin. Run once in the Supabase SQL editor
-- after creating the user in Authentication → Users → "Add user" (with a
-- password and "Auto confirm user" ticked). Replace the email and name.
insert into public.staff (user_id, role, full_name, email, active)
select id, 'admin', 'Full Name Here', email, true
from auth.users
where email = 'name@example.com'
on conflict (user_id) do update set role = 'admin', active = true;

-- Check:
select s.full_name, s.role, s.active, u.email from public.staff s join auth.users u on u.id = s.user_id;
