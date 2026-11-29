# 💪 Reps Count — a simple gym workout tracker

Reps Count is a phone app that helps you **follow your weekly gym plan, log every set, and stay motivated**.
You open it at the gym, it shows today's workout, you tick off each set, and it cheers you on with a gorilla mascot 🦍.

I built this app step by step with the help of AI (Claude Code), as a learning project.

---

## 📲 Try it (Android)

1. Go to the **[Releases](../../releases)** page of this project.
2. Download the file **`RepsCount-1.0.0.apk`**.
3. Open it on your Android phone and allow "Install from unknown sources" when asked.
4. Create an account with a username and password, and you're ready.

> iPhone is not available yet (Apple charges a yearly fee to publish apps).

---

## ✨ What the app does

| Screen | What you can do |
| --- | --- |
| **Today** | See today's workout from your plan. Tap an exercise, enter weight and reps, tick each set. |
| **Plan** | Set up your weekly plan: which body parts on which day, which exercises, how many sets/reps. |
| **Progress** | Charts of your weekly progress and each exercise, plus a full history of past workouts (you can edit them). |
| **Challenges** | Earn badges, keep your streak alive, and try weekly challenges. |
| **Settings** | Pick a theme (Original, iOS Dark, iOS Light), turn sounds/vibration on or off, set daily reminders. |

**Fun extras**

- 🏆 **Personal records (PRs):** the app notices when you lift heavier than ever before and celebrates.
- 🎉 **Celebration screen** when you finish a workout: total sets, weight lifted and new PRs.
- 📝 **Notes for next time:** write a note after your workout; it shows up the next time you train the same muscles.
- 🔁 **Week A / Week B exercises:** swap exercises every other week (for example Deadlift one week, Rows the next).
- ⏰ **Reminders:** a morning message saying what you're training today, and an evening nudge if you skipped.
- 🦍 **Gorilla stickers** pop up to cheer you on.

---

## 🛠️ How it's built (in simple words)

- **The app** is made with **Expo / React Native**, a tool that lets one codebase run on Android, iPhone and the web.
- **The data** (your account, plan and workouts) is saved online in **Supabase**, a free database service.
  Each user can only ever see **their own** data (this is called Row Level Security).
- **The APK file** (Android install file) was built for free with **Expo EAS Build**.
- Everything uses **free plans**: no paid services.

### Folder guide

| Folder | What's inside |
| --- | --- |
| `src/app/` | The screens (Today, Plan, Progress, Challenges, Settings, Login) |
| `src/components/` | Building blocks such as buttons, cards, charts and pop-ups |
| `src/lib/` | The app's "brain": plans, history, PRs, challenges, reminders |
| `assets/` | Pictures, gorilla stickers, sounds and fonts |
| `supabase/` | The database setup (tables and security rules) |
| `scripts/` | Small helper tools I used while building (sounds, test data) |
| `project-notes/` | My notes and the prompts I gave the AI while building this app |

---

## 🧑‍💻 Run it yourself (for developers)

You need [Node.js](https://nodejs.org) and the **Expo Go** app on your phone.

```bash
npm install
cp .env.example .env.local   # then put your own Supabase URL and publishable key in it
npx expo start               # scan the QR code with Expo Go
```

To create your own database, follow [`supabase/SETUP.md`](supabase/SETUP.md).

> 🔒 **Secrets are never uploaded.** Real passwords and keys live in `.env` files that stay on my computer only.
> The Supabase "publishable" key in `eas.json` is meant to be public (it is inside every copy of the app anyway);
> the data is protected by the database's security rules.
