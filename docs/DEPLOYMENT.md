# Free Hosting & Deployment Guide (Render + Neon PostgreSQL)

This guide walks you through hosting **Exam Results Analyzer** live on the internet for **\$0/month** (no credit card required), so friends can beta-test it and you can showcase it on your portfolio.

Everything (React frontend + Java Spring Boot backend + Python analytics) is bundled into a single **Docker container** via the root [Dockerfile](../Dockerfile), while **Neon** provides a free permanent **PostgreSQL** database.

---

## Step 1 — Create Your Free PostgreSQL Database on Neon (2 minutes)

1. Go to [https://neon.tech](https://neon.tech) and sign up (you can sign in with GitHub).
2. Click **Create Project**:
   - **Project name:** `exam-results-analyzer`
   - **Region:** Pick the closest region (e.g., Europe / Frankfurt)
3. Once created, click **Connection Details** and select **Parameters only** (or inspect your connection string):
   - Note down:
     - **Host** (e.g., `ep-cool-forest-123456.eu-central-1.aws.neon.tech`)
     - **Database** (usually `neondb`)
     - **Username** (e.g., `neondb_owner`)
     - **Password** (your generated password)
4. Build your JDBC URL using those values:
   ```text
   jdbc:postgresql://<HOST>/<DATABASE>?sslmode=require
   ```
   Example:
   ```text
   jdbc:postgresql://ep-cool-forest-123456.eu-central-1.aws.neon.tech/neondb?sslmode=require
   ```

---

## Step 2 — Deploy the App on Render (3 minutes)

1. Go to [https://render.com](https://render.com) and sign in with GitHub.
2. Click **New +** → **Web Service**.
3. Select your GitHub repository: **`Keith-11th/Exam-Results-Analyzer`**.
4. Configure the service:
   - **Name:** `exam-results-analyzer`
   - **Runtime:** **Docker** *(Render auto-detects the `Dockerfile` in the repo root)*
   - **Instance Type:** **Free (\$0/month)**
5. Scroll down to **Environment Variables** and add these:

| Key | Value |
|-----|-------|
| `SPRING_PROFILES_ACTIVE` | `prod` |
| `DB_URL` | `jdbc:postgresql://<YOUR-NEON-HOST>/<YOUR-DB>?sslmode=require` |
| `DB_USER` | `<YOUR-NEON-USERNAME>` |
| `DB_PASSWORD` | `<YOUR-NEON-PASSWORD>` |
| `APP_ADMIN_EMAIL` | Your admin email (e.g. `admin@school.edu` or your own email) |
| `APP_ADMIN_NAME` | Your name (e.g. `Keith Kirabo`) |
| `APP_DEFAULT_OTP` | Your chosen default temporary OTP (at least 8 characters, e.g. `School@2026`) |

6. Click **Create Web Service**.
7. Wait ~3–5 minutes for the first Docker build (Node builds React, Maven packages Spring Boot, and Python 3 is installed).
8. Once the status says **Live**, open your Render URL (e.g., `https://exam-results-analyzer.onrender.com`)!

> **Free-tier note:** Render's free tier puts the server to sleep after 15 minutes with no visitors. The very first visitor after a sleep period waits ~30–50 seconds for it to wake up, then it runs normally.

---

## Step 3 — First Login & Setting Up Teachers with Default OTPs

1. Open your live URL and sign in using the **`APP_ADMIN_EMAIL`** and **`APP_DEFAULT_OTP`** you set above.
2. You will immediately be taken to the **"Set your personal password"** screen — change the default OTP to your own private password.
3. Click **Manage Teachers** in the top bar:
   - Enter any friend's or teacher's **Full Name** and **Email**.
   - Leave **Temporary OTP** blank to use your configured default OTP, or type a custom temporary OTP for that person.
   - Share the email + temporary OTP with them. When they sign in, the app forces them to replace the temporary OTP with their own private password before they can view or enter marks.
   - If someone forgets their password, click **Reset OTP** next to their name to issue a new temporary OTP.

---

## Automatic Updates

Every time you run `git push origin main` on GitHub, Render automatically rebuilds and redeploys your live site while keeping all teachers, students, and marks safely stored in Neon PostgreSQL.
