# School Report Maker — web app

The web app is a browser version of the report maker, published with the product
website on the `gh-pages` branch:

- Web app: https://asiimwe3.github.io/school-report-maker/app.html
- Documentation: https://asiimwe3.github.io/school-report-maker/docs.html
- Website: https://asiimwe3.github.io/school-report-maker/

## What it does

1. Create a school workspace (name, email, password, school, district).
2. Add classes (Primary / O-Level / A-Level), subjects per level, and students.
3. Enter marks: EOT for Primary; BOT, MID and EOT for O-Level and A-Level.
4. Results: grade per subject, average, competition-ranked position, and the
   overall result (PLE aggregate and division, UCE result indicator, UACE points).
5. Report cards: class teacher and head teacher comments, then print one student
   or the whole class (print dialog, Save as PDF).

## How it is built

- Static files only: `app.html`, `app.css`, `app.js` (no build step, no server).
- The workspace is stored in the browser's `localStorage` under `srm-web-v1`.
  Passwords are stored as a salted SHA-256 hash (WebCrypto).
- Grading follows `core/src/main/kotlin/com/derycode/srs/core/grading/Grading.kt`:
  PLE 1–9 with aggregate of the best four subjects and divisions
  1 (4–12), 2 (13–17), 3 (18–22), 4 (23–26), U (27+);
  UCE A–E with CA (average of BOT and MID) 20% + EOT 80%;
  UACE A–F with points and the best three subjects.
- Design tokens are the desktop console's own palette: cream #F4F0E7, card
  #FBFAF7, ink #18352E, accent #237B71, deep #112C26, gold #C59A4A.

## Known differences from the desktop console

- The web workspace is per browser and per device; it does not sync with the
  desktop data file or with other browsers.
- PLE division bands in the web app use the standard UNEB aggregates above.
  The desktop scheme table in `GradingSchemes.PLE` currently puts Division 1 at
  aggregate 4 only (its test asserts aggregate 10 → Division 2) and has not been
  changed here.
