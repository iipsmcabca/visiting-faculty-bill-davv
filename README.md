# Visiting Faculty Management (GitHub Pages + Google Sheets)

- **Frontend:** static site on GitHub Pages (`index.html`, `app.js`, `styles.css`, `config.js`)
- **Backend:** Google Apps Script web app (`apps-script/Code.gs`), with Google Sheets as the database

## Setup (about 10 minutes)

### 1. Google Sheet + Apps Script
1. Create a new Google Sheet (for example "VFMS Database") in the institute's Google account.
2. Open **Extensions → Apps Script**. Delete the sample code and paste all of `apps-script/Code.gs`.
3. Near the top of the file, set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` (at least 10 characters). Change `LETTER_PREFIX` too if you want a different letter number prefix.
4. Choose the **`setup`** function in the toolbar and click **Run**, then allow the permissions it asks for.
   This creates the tabs Users, Subjects, Appointments, Lectures, Bills and BillItems, and the admin account.
5. Click **Deploy → New deployment**, choose the type **Web app**, and set:
   - Execute as: **Me**
   - Who has access: **Anyone**
   
   Click **Deploy** and copy the **Web app URL** (it ends with `/exec`).

### 2. GitHub Pages
1. Open `config.js` and paste the Web app URL into `API_URL`.
2. Push the repo, then open **Settings → Pages → Source: Deploy from branch → main / (root)**.
3. Open `https://iipsmcabca.github.io/visiting-faculty-bill-davv/`.

### 3. First login
Sign in as the admin and use **Change Password** in the menu. Then set `ADMIN_PASSWORD` back to `''` in the Apps Script editor and save. It is only used once, by `setup()`. Never commit a real password to this public repo.

## Bill format (Annexure-IV)
- **Faculty fill the bill details once, at registration.** They can edit them later in **My Profile**.
  - Personal: Name, Mobile, Address, Qualification, Designation, and UVFIN (if allotted).
  - Payment: PAN, Aadhaar, bank name, account number (typed twice), IFSC, and income-tax deduction %. Any bank is accepted.
- **Checks:**
  - PAN format, with 4th letter P for an individual.
  - Aadhaar checksum (Verhoeff).
  - IFSC must be a valid 11-character code (4 letters, 0, then 6 letters or digits).
  - The same PAN or Aadhaar can't be used on two accounts.
  - The faculty member must tick the declaration.
- Admins see PAN, Aadhaar and account number masked. Revealing them is recorded in the Audit tab, and changes to bank or identity details are audited too.
- A bill can't be generated while a faculty member's profile is incomplete. Their dashboard asks them to complete it.
- **Printed bill:** page 1 is the exact DAVV **ANNEXURE-IV** layout, with lectures grouped by subject, dates with hours, rate, amount, amount in words, undertaking with TDS %, bank box, and UVFIN boxes. Page 2 is the **Visiting Faculty Teaching Attendance** sheet. If the total is over ₹30,000 for the month, a warning is shown on screen.

## Forgot password
- **Anyone, faculty or admin,** can click **Forget Password ?** and enter their e-mail. The system e-mails a **one-time link** that is valid for 30 minutes. It is sent from the Google account that runs the script, and the user sets a new password on the site.
  - The reply is the same whether or not the e-mail exists, so the form can't be used to find out who has an account.
  - Requests are limited to 3 per hour per e-mail.
  - Only a SHA-256 fingerprint of the link is stored, in the **PasswordResets** tab. Requesting a new link cancels the old one.
  - Resetting the password signs that account out everywhere.
  - If the e-mail can't be sent (for example, Google's daily limit is used up), the account is flagged **reset requested** and an admin can reset it by hand.
- **Run `authorizeEmail` once** in the Apps Script editor so the script may send e-mails. It sends a test e-mail to `ADMIN_EMAIL`.
- **If the main administrator forgets the password,** run **`resetSuperAdminPassword`** in the Apps Script editor. The **Execution log** shows a temporary password, visible only to the person running it. Sign in with it and set a new password straight away.
- Admins can still reset any faculty password by hand (**Faculty → Reset password**), and the super admin can reset department admins' passwords (**Department Admins**).

## Updating the backend
Open **https://iipsmcabca.github.io/visiting-faculty-bill-davv/tools/copy-backend.html**, click *Copy code*, paste it over everything in `Code.gs` (Ctrl+A, Ctrl+V), Save, then Deploy → Manage deployments → Edit → **New version**.

After you edit `Code.gs`, click **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. This keeps the URL the same.

## Departments
The first page asks the user to pick a department: **IIPS, SCSIT, SATHM or SOE**.
- **Faculty can teach in several departments with one account.** They keep one profile and one set of bank details. Each department approves them separately, through rows in the **Memberships** tab.
  - Register under one department. To teach in another, sign in under that department, or pick it from **My departments** on the dashboard. A request goes to that department's admin.
  - The department chosen controls what they see: its subjects, appointments, lecture log and bills only. Switching takes one click on the dashboard or the header chip.
  - Bills are made per department, so an IIPS bill never includes SCSIT lectures.
  - Admins see an **Also teaches in** column in their Faculty list.
  - To change a faculty member's departments by hand, edit the **Memberships** tab (`dept` = IIPS/SCSIT/SATHM/SOE, `status` = pending/approved/rejected). The `dept` column in Users is only the faculty member's first department.
- The admin created by `setup()` is the **super admin** (main administrator: `iipsmcabca@gmail.com`). If your super admin was created with another e-mail, run `updateSuperAdminEmail()` once in the Apps Script editor. The super admin can switch department using the chip in the header, and creates or **deletes** **department admins** from *Department Admins*.
- A department admin sees only their own department's faculty, subjects, appointments, lectures and bills.
- Letter numbers start with the department code, for example `SCSIT/VF/Jan-June2027/0001`.
- To add a department, add it to `DEPTS` in **both** `app.js` and `Code.gs`. Contact phone and e-mail for each department are set in `DEPTS` in `app.js`.

## Workflow
1. **Faculty registers** (one-time bill details) → the **department admin approves** (Dashboard or Faculty Management).
   - **Roles:** Super admin (all departments) → Department admin (one department) → **Program Incharge** (one department, chosen programmes).
   - **Program Incharge:** the PI first registers (Register Now → choose **Program Incharge / Staff** – only name, mobile and designation; no bank, PAN or Aadhaar) and is approved in Faculty Management. The department admin then opens **Program Incharges**, picks the user, ticks their programmes and clicks **Give PI role** (Programmes / Remove role / **Delete** later; Delete removes the login permanently, is refused if the PI also has subject allocations or bills as faculty, and only removes them from this department if they also belong to another one). The PI signs in with their own account and gets an extra *Program Incharge* menu (PI Dashboard, Allot Subjects, Programme Subjects) – only for their programmes, and only in that department. PIs never see bank/PAN/Aadhaar, attendance or bills.
2. **Faculty Management**: search and filter (Approved / Pending / Rejected, Active / Inactive), **View** profile, **Assign UVFIN** (typed, or created automatically from the name), **Enable / Disable** (records who did it), Edit details, Export.
3. **Subject List**: add subjects one by one or paste many lines (`code, name, programme, semester`).
4. **Subject Allocation**: faculty → programme → semester → section → subject, session (e.g. 2026-27), **Theory / Practical**, **per-hour rate ₹200 / ₹400 / ₹800**. Active at once; Edit or Revoke later.
   - **Faculty menu (as in the original system):** Dashboard (My Allocated Subjects) · Mark Attendance (List or Grid/calendar view; whole hours by default, tick *Enable 30-minute intervals* for :30 times) · Attendance History (filters by subject / all time / today / this week / month / status, totals, Export, 10 per page) · View Bill (preview the Annexure-IV bill of any month from office-verified classes, Print / Save PDF, then **Submit bill**). My Profile (title Dr./Prof./Mr./Ms./Mrs./CA. printed before the name) and Change Password open from the name at the bottom of the menu.
   - **Program Incharge menu (as in the original system):** Dashboard · Faculty Management · Subject Allocation (own programmes; a programme, semester or subject not in the list can be typed) · Attendance Records · Bill Generation · Monthly Summary. Only the department admin manages admins, Program Incharge roles and the Subject List, edits faculty details and resets passwords.
   - **Monthly limit:** a bill never goes above ₹30,000 – classes (in date order) that would cross it are left out and shown as a note.
5. **Attendance**: faculty records each class with **start and end time** (30-minute steps; hours are worked out). The Program Incharge can also add or clear classes for any faculty member from **Attendance Records** (a calendar per month); those are verified at once. Faculty entries are checked in **Verify Attendance**.
6. **Bill Generation**: one Annexure-IV bill per faculty member per month from the verified classes (faculty can also generate their own). Bill history with month filter, search, Preview, Approve, Mark paid, Delete, Export.
7. **Monthly Summary**: payment sheet for a month – UVFIN, name, Aadhaar, PAN, hours, amount, TDS % (default 10) and net amount, with signature lines for each programme's Program Incharge and the Director. Print / Save PDF (landscape) or Export to Excel (CSV, includes bank details).

Rules: a month's classes cannot be changed after its bill is generated (delete the bill first); a class cannot overlap another class of the same faculty member; bills over ₹30,000 are flagged.

## Security notes
**Passwords**
- Rules: at least 10 characters, with upper-case, lower-case, a number and a symbol. Common words (password, admin, davv, iips…), the user's e-mail name and 4 repeated characters are rejected.
- Only a PBKDF2-HMAC-SHA256 hash is stored, with 1000 iterations and a random salt for each user. Old hashes are upgraded automatically at the next sign-in.
- Temporary passwords (for new admins and resets) are random. The user **must change one** before anything else works.

**Sessions**
- Signed tokens last at most 12 hours. A password change or reset, or a rejected registration, ends every existing session for that account.
- The browser keeps the session only in that tab (`sessionStorage`), so it ends when the browser closes. It signs out automatically after 30 minutes idle.

**Access**
- Only `ADMIN_EMAIL` (iipsmcabca@gmail.com) can be super admin.
- Every other account needs a valid `dept` (IIPS / SCSIT / SATHM / SOE). Lower-case and extra spaces are accepted. An empty or unknown department is refused.
- Department admins can only read or change their own department's records. Faculty can only see their own.

**Abuse limits**
- After 5 wrong passwords, that e-mail is locked for 15 minutes.
- Forgot Password allows 3 requests per hour per e-mail. Registration allows 5 attempts per hour per e-mail.
- Every input has a length or range check, and values starting with `= + - @` are stored as text, never formulas.

**Audit log**
- The **Audit** tab records admin sign-ins and every admin action: approvals, admins created, password resets, PAN and bank reveals, appointments and bills.

**Website**
- A Content Security Policy allows scripts only from this site and connections only to Google Apps Script. There is no inline JavaScript, and no referrer is sent.

**Keep the Google Sheet private.** Anyone with edit access to it can change the data. Share it only with the main administrator.

## Releasing frontend changes
After you change `app.js`, `styles.css` or `config.js`, increase the `?v=` number on their links in `index.html`. Otherwise browsers may keep running the old copy.

## Customise
- Institute name, address, phone and e-mail: the `CONFIG` block at the top of `app.js`.
- Letter and bill wording: `letterView()` and `billView()` in `app.js`.
