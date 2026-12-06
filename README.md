# EduTrack

<!-- PRIVATE_OWNER_START -->
## Private owner sign-in
Role: Super Admin
Owner username: admin
Owner password: admin@chief

Keep these bootstrap details and the source repository private. Sign out of the
public demo, select Super Admin, and enter the owner account above. Database
manager → Change Super Admin credentials re-encrypts the release. Publish the
downloaded EduTrack.vault to activate the new credentials on every device.
For a newly initialized live campus, the separate Admin login is admin / admin123;
change its password immediately. Existing campus credentials are not reset.
<!-- PRIVATE_OWNER_END -->

EduTrack — single-file school workspace | SETUP AND OPERATING GUIDE

1. QUICK START. Open the hosted index.html over HTTPS. The initial Main Campus
   is a deliberately public, local-only sample workspace with fictional data.
   No Google account or server is needed to try it. Demo edits stay on this
   browser. Do not enter real student records in the demo. The demonstration
   is not an authentication boundary; live campuses are independently guarded.

   The public demo does not grant Settings, Database manager, Users or Activity
   log access. Campus administrators manage their own live school; release files
   require a separate Super Admin sign-in. Initial credentials are in the private
   owner's README, not the public application. Browser-delivered HTML/JavaScript
   remains inspectable: protect backend files and archives, not ordinary UI code.

2. GOOGLE SHEETS. Create a new, private spreadsheet owned by a school-managed
   Google account. Do not make the spreadsheet itself publicly readable.
   Open Extensions → Apps Script. Replace Code.gs with the supplied Code.gs.
   If setup reported “makeSeed is not defined”, download the updated Code.gs
   from Database manager and replace the ENTIRE script, rather than appending
   code. It includes makeSeed and all its dependencies. Do not delete your
   spreadsheet or its sheets. If setup already created the headers, the same
   setupEduTrack function can be run again to complete initialization.
   For “Unexpected token =” in the payroll helpers, replace the entire Code.gs
   with this release. It avoids logical-assignment operators and is syntax-checked
   against ECMAScript 2020 during packaging. Use the Apps Script V8 runtime.
   Save, select setupEduTrack, click Run and approve spreadsheet permissions.
   This binds the spreadsheet ID, creates all 16 sheets and seeds sample records.
   Use a separate spreadsheet and deployment for each campus. Back up before
   replacing an existing installation. Change seeded names and records before
   live use. Do not hand-edit the chunked JSON storage columns.

3. DEPLOY. Deploy → New deployment → Web app → Execute as Me → Access Anyone.
   Authorize and copy the HTTPS deployment URL ending in /exec. Use /exec, not
   /dev. On backend updates, edit the deployment and select a new version.
   Organization policies must allow anonymous web app access. All protected
   actions still require a server-issued session; hosting access is not role
   authorization. Keep the backend under your organization's control.

4. CONNECT. Sign in as Super Admin, open Database manager → Add database. Name the campus,
   paste its /exec URL, save and switch using the header selector. Use the
   campus credentials in your private README. Change the password immediately; reading school records
   is blocked until this is done. Deploy and claim the administrator account in
   one sitting, before sharing the deployment URL. For pre-provisioned rollouts
   customize the bootstrap credential in initialize_ before setup. The username
   and salted password digest are stored in Settings; cleartext passwords are
   never returned. Apps Script does not expose Web Crypto SubtleCrypto, so the
   backend uses Utilities.computeDigest(SHA_256). The local sandbox uses
   crypto.subtle. Live sessions expire in 6 hours and may expire sooner on cache
   eviction. Role permissions are checked for every request. Password changes
   invalidate other admin sessions. Eight failed attempts trigger a 15-minute
   account lockout. Admission numbers function as credentials by request; keep
   them private. Parent and student credentials select different read-only
   panels linked to the same student and are not independent identity proof.
   SHARE ACCESS. Database manager → Share school access → Copy sign-in link.
   The link selects this campus on any device, but grants no access by itself.
   Use Users → Add teacher, then edit the account’s assignments to choose its
   class using the grade radio buttons, then select Assigned for every subject
   taught in that stream and pathway. Switch classes to build the complete
   teaching load and save once. Not assigned removes only that exact pairing.
   All saved pairings are shown in the summary. Unassigned accounts see
   no academic records. Teachers may save and delete only assigned results.
   Existing assignments are preserved; accounts without assignments need them
   configured in Users. Use Add accounts
   clerk for finance-only staff. Admin → Activity log shows authenticated access
   and writes, with staff identity and time. Clerks cannot edit grades or users.
   Settings → Senior pathways selects at least two available pathways. Subjects
   can be offered in specific senior pathways. Registration and transition
   populate the Senior school register automatically. Disabled pathways do not
   erase historical enrollment. Teachers cannot see admission passwords, contact details,
   or financial ledgers. Family accounts remain restricted to their own child.
   Existing campuses: replace Code.gs and deploy a NEW VERSION of the same
   deployment to enable teacher accounts, combined rankings and faster writes.

5. HOST. Publish ONLY the contents of dist: the standalone page, manifest,
   service worker, icons, font license and encrypted EduTrack.vault. Never put
   plaintext Code.gs, README.md, EduTrack.zip or maintainer sources in a public
   repository or static directory. Keep the owner repository private. The same
   static distribution supports GitHub Pages and Vercel. Export the encrypted
   release file from the owner's Database manager when moving to another host.
   Replacing the hosted vault is necessary for credential rotation to take
   effect on other devices. Keep your private build README's owner credentials
   current before packaging the next software release. Remove older public
   deployments if they previously exposed downloads. Previous copies cannot
   be withdrawn from people who already downloaded them.
   All paths are relative; no npm, bundler, React, CDN or external fonts are
   required. The source archive includes the standalone page and backend.

6. CONFIGURE. Configure school details, logo, signatures, academic dates and
   per-class fee schedules in Settings. Add bank and mobile-payment details.
   Terms and fee amounts are configurable examples, not official Kenyan dates
   or regulated rates. The school sets class prices; at registration the guardian
   selects applicable items for each term on the class fee card. Own transport
   incurs no transport charge. Tick boarding, lunch or other optional items only
   for the terms used. A one-off charge is selected in its billing term only.
   Select the academic year to plan another year; save the registration once.
   Admins can revise selections by editing the student. Family logins remain
   read-only. Stored item prices are snapshots; changing class prices does not
   rewrite agreed charges. Annual payable is the sum of planned terms, not the
   current term multiplied by three. Unplanned terms have no recorded charges.
   Fee register supports term and whole-year views, with payments for the same
   period. History shows the itemized yearly fee card. Legacy current charges
   remain intact until itemized. Financial history prevents deletion;
   archive such students with Inactive status instead.

   NOTIFICATIONS. The bell refreshes the active campus records when opened.
   Upcoming dates cover 30 days; balances use the configured current year and
   term. The badge counts unread notifications, not individual debtors. Read
   state is local to the account, campus and browser. A changed balance creates
   a new notification. Failed live reads do not produce a new reminder.
   Fee reminders → WhatsApp reminders lists every positive current-term balance.
   Review the guardian number and amount, open the private chat, and press Send
   in WhatsApp. Nothing is sent automatically or claimed delivered. Enter the
   guardian's actual number in the student profile; invalid/missing numbers
   must be corrected before sharing. Use contacts authorized for school fees.

   TIMETABLE. Select a section, then a class or All classes. Each weekday lists
   its classes in grade order. Administrators can edit daily times and add or
   remove breaks; lesson period IDs do not change. Slots must not overlap.
   Print timetable produces one landscape schedule for the selected classes.
   School letterheads appear once per document, not on each continuation page.
   In bulk reminders each separate family's letter retains its first-page header.

7. ACADEMICS. Select year, term, grade, subject and assessment. Blank cells are
   unassessed, not zeros. Saving updates the unique student/subject/period/exam
   record. Under the specified CBC bands a zero is NG, 0 points; 1 to 10 is BE2.
   Fractional marks use lower-inclusive thresholds. Pre-school uses participation
   descriptors without numerical ranks or points. Ties share competition rank.
   Term reports combine Opener, Midterm and End Term. Administrators can enter
   all three directly using Enter term marks on the report form. Yearly reports
   and transcripts group the nine exams under their three terms. Means and
   ranks use recorded scores only; missing exams are not zero. Separate
   Assessment records remain in marklists and are not part of the nine exams.
   The annual line plots each exam’s subject mean, with gaps for missing exams.
   Reports can be printed or saved as PDF in the system
   print dialog. In the layout, disable browser-added headers/footers for best
   output. Use whole-school or class filters in Result analysis. Transition
   promotes a Grade 9 learner to Grade 10 and applies that grade's fee schedule.

   EXAMINATION PAPERS. Admins and assigned teachers can write questions or upload
   a PDF, JPEG, PNG or text file (1 MiB maximum). Papers are stored in Exams;
   students/parents cannot read the private question bank. Both crests, address,
   class, description and timing use live school settings when generating a paper.
   PDF uploads are embedded page by page into a new branded PDF (60 pages max).
   Use the PDF viewer's Print command. No external PDF service receives the paper.
   New authored papers number questions automatically. Choose Multiple choice
   (2–8 lettered options), Short answer, or Paragraph. Printed papers include
   response space for written answers. Existing free-text papers are preserved.
   New papers default to a school-set KCSE-style mock format: editable paper
   code/number, name/index/signature/date, candidate instructions, sections,
   examiner's score table and per-question marks. This is NOT an official KNEC
   examination. Existing papers retain their layout until edited.
   Graph sheets can be printed on their own or attached to authored questions.
   Choose blank axes or y = ax² + bx + c, axis bounds/steps and subdivisions.
   Candidates complete the value table and plot the curve themselves. Teachers
   see the completed table and worked curve only in the separate marking scheme.
   Open a paper → Marking scheme to enter model answers, workings and marking
   points; save a draft or post to authorized staff. Re-editing the paper returns
   its scheme to draft. Posting requires an answer and allocation for each row.
   Math & chemistry notation inserts symbols, stacked fractions, powers, roots,
   subscripts and chemistry formulae into the focused question or choice. The
   source remains editable; previews and printouts typeset the notation offline.
   Photo, diagram & labels accepts PNG/JPEG/WebP per question (up to 8 MiB
   before resizing). Tap the image to place labels, points and rings; select
   a mark to edit, move its label or delete it. Annotations are saved separately
   from the image and retain their positions when resized and printed. Combined
   exam records must fit the school database's request limit.
   Drag the figure's Move grip or resize corner, or set its width, offset,
   spacing and placement numerically. Drag a label or its independent target
   to extend the leader. Choose straight, curved, arrow or wavy leaders and a
   line weight. Text-only marks name parts without a leader. For exact placement,
   use Precise mark coordinates. The photo and annotations are composited into
   an embedded PNG before printing; the saved original remains editable.
   The editable figure has a white callout margin: 0–100% is the original
   picture, and labels, arrows and ink can extend to −45% or 145% on each axis.
   Start a blank sketch or draw on an uploaded diagram using Freehand / handwriting.
   Undo, redo or erase individual strokes. Only the image, labels and smoothed
   ink print; the editing handles and picture-edge guide never print.
   Type a common compound name or a supported word equation in a question or
   answer choice, then choose Use notation (or Alt+Enter). Sodium chloride
   becomes NaCl; rust uses an idealized hydrated-oxide formula with variable n.
   The local helper balances named reactants and products, not unknown reactions.
   For maths, try “x squared plus three quarters”, “square root of 25” or
   “(x+1)/(x-1)”. Suggestions format expressions without solving or evaluating
   them. Nothing replaces the teacher’s words until the suggestion is accepted.
   Authored questions flow in one or two columns, with an optional divider.
   Uploaded PDFs and scans keep their existing layout. The configured footer
   prints at the bottom of every A4 page, not immediately after a question.
   Settings → School footer controls the workspace and document footer. The
   {school}, {year} and {motto} tokens follow the current school profile. The
   dashboard uses the administrator display name from School profile, or Admin.

   PAYROLL. Admins and accounts clerks can create one payslip per employee/month.
   In Teachers and Support staff, administrators enter each employee's details,
   monthly gross pay and payroll start month once. EMPL-001 and PAY-001 start
   separate, campus-wide employee/payroll sequences allocated under the save lock.
   Staff profiles do not create login accounts. Set salary advance and staff loan
   recoveries for a specific month; these post-tax amounts reduce net pay, not PAYE.
   Payroll shows the employee roster and estimates. Create payslips issues all
   missing slips for active eligible staff in the selected month. Existing slips
   are never overwritten by generation. Change issued amounts through Edit payslip.
   Set a profile to Inactive to stop future issuance without removing its history.
   P9A lists all employees immediately; tax totals use issued payslips only.
   The Payroll sheet stores validated inputs and the calculated rate snapshot.
   Salaried 2026 profile: PAYE monthly bands 24,000 at 10%, next 8,333 at 25%,
   next 467,667 at 30%, next 300,000 at 32.5%, balance at 35%; resident relief
   up to 2,400. SHIF 2.75% of gross (minimum 300). AHL 1.5% each side. NSSF
   6% matched; Jan thresholds 8,000/72,000; from Feb 9,000/108,000. NITA 50
   per employee is employer-only, subject to exemption. HELB uses the amount on
   the repayment notice. No flat HELB rate is invented. Non-salaried AHL is not
   processed as employment income. Taxable benefits are not added to cash net.
   Pension/medical/mortgage eligibility and approved insurance premiums must be
   verified by the school. Do not apply these rules to another tax year without
   reviewing an updated rate profile. Only enter real payroll in a live campus.
   P9A, P10, NSSF, SHA, HELB, Housing Levy and NITA are printable reconciliation
   schedules with CSV exports, not direct iTax/agency submissions or certified
   upload templates. Reconcile to the official portal before filing.
   References for the 2026 rate profile (reviewed November 2026):
   KRA: https://www.kra.go.ke/individual/filing-paying/types-of-taxes/paye
   NSSF: https://www.nssf.or.ke/notice-to-employers-year-4-2026-nssf-contribution-rates
   HELB: https://employers.helb.co.ke/docs/HELB_Employers_Portal_Guide.pdf
   SHIF: https://grandentry.co.ke/insights/kenya-payroll-deductions-2026

8. OFFLINE / INSTALL. Visit once while online. Use Install app, Chrome's install
   menu or Safari → Share → Add to Home Screen. The service worker caches only
   the public shell, not tokens or private API responses. The local demo works
   offline; a live campus requires an internet connection. Writes are never
   queued or presented as saved when disconnected. The worker's scope is the
   repository directory. Clear site storage to reset this device's demo and
   saved connections (this never deletes spreadsheet data).

9. API. POST text/plain containing {action,payload,token,requestId} with CORS
   and redirect following. Replies are {ok:true,data} or {ok:false,error:{code,
   message}}. get/list actions also support GET. JSONP is restricted to trusted
   read requests and callbacks named eduCb followed by 8–80 alphanumerics.
   JSONP does not support login or mutations, and its query tokens can appear
   in browser/network logs. Prefer fetch. Only enable it for deployments you
   own. Init automatically repairs missing sheets without overwriting existing
   records. Writes use a script lock and idempotency keys for retry safety.
   Callback validation and JSON escaping prevent script-context injection.
   Sheet cells use inert prefixed, chunked JSON, preventing formula execution
   and keeping large images below the individual cell size limit.

10. OPERATIONS. Back up the spreadsheet, restrict editor access, and document
    privacy, consent and retention policies for your institution. Google Apps
    Script has execution and storage quotas. This implementation suits individual
    small-school campuses, not unbounded high-volume workloads. Test your
    deployment's permissions, throughput, role restrictions, fee calculations,
    print layout and recovery before importing real school data. Local storage
    is device-specific. Sign out on shared devices. The complete local demo is
    not a substitute for reviewing your institution's live deployment.


BUNDLED TYPEFACE LICENSE
Copyright 2014 The DM Sans Project Authors (https://github.com/googlefonts/dm-fonts)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.


BUNDLED PDF-LIB LICENSE
MIT License

Copyright (c) 2019 Andrew Dillon

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
