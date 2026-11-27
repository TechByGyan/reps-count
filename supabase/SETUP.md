# Connect Reps Count to Supabase (free plan, about 5 minutes)

## 1. Create a free project
1. Go to https://supabase.com and click **Start your project**.
2. Sign up with GitHub or email. No card is needed for the **Free** plan.
3. Click **New project**:
   - **Name:** `repcount`
   - **Database password:** click *Generate*, then save it somewhere safe (you won't need it in the app).
   - **Region:** pick the one closest to you.
   - **Plan:** Free.
4. Wait about a minute while the project is set up.

## 2. Turn off email confirmation
Reps Count logs in with a **username**, so it doesn't send emails.
- **Authentication → Sign In / Providers → Email**
- Switch **Confirm email** to **OFF** and click **Save**.

## 3. Create the tables
- **SQL Editor → New query**
- Open `gym-app/supabase/schema.sql`, copy everything, paste it in and click **Run**.
- You should see "Success. No rows returned".

## 4. Copy the two keys into the app
- **Project Settings → API Keys** (or the **Connect** button at the top)
- Open `gym-app/.env.local` and fill in:
  ```
  EXPO_PUBLIC_SUPABASE_URL=https://<your-project-id>.supabase.co
  EXPO_PUBLIC_SUPABASE_KEY=<the "publishable" key, starts with sb_publishable_>
  ```
  The publishable key is meant to live inside apps. Your data is protected by the database rules in `schema.sql`.
  **Never** use the `secret` / `service_role` key in the app.

## Free-plan notes
- 500 MB database and 50,000 monthly active users, far more than you'll need while building.
- A free project **pauses after 7 days with no activity**. Click **Restore** in the dashboard to wake it.
