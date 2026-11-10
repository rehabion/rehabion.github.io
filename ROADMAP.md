# Danisa roadmap

Ordered by what moves a clinic pilot forward. ✅ = built.

## Now: make the pilot clinic love it
- ✅ Receptionist (voice and text, Urdu/English/Punjabi), red-flag screening, Telegram hand-over
- ✅ Booking without the AI ("Book without talking"); "Already booked?" to find, cancel or add to calendar; the chat falls back to the form when Gemini is down
- ✅ Staff: walk-in / phone bookings, WhatsApp reminder button, SOAP scribe, home-exercise coach, 30-day numbers
- ✅ Phone line kit (Part B): Dograh on Oracle Always Free; inbound calls; reminder and call-back calls
- **Turn on Gemini billing.** The free quota is the biggest risk to a live pilot.
- ✅ Reschedule in one step (`move_appointment`: same code, by voice, chat, phone or the "Change time" button)
- **Waiting list:** when a slot is cancelled, offer it to the next person by WhatsApp or a call.
- **Staff notes on a booking:** for example "bring MRI" or "female physio requested".
- **Therapist days off and leave:** block a therapist's slots for a date without changing the weekly hours.

## Next: things only REHABION can do
- **Measured progress in the patient's language:** each week, a WhatsApp or voice note from Danisa ("your shoulder went from 84° to 97° in three weeks") built from RBN-001 and RBN-002 data. It's motivating, and it's evidence for the clinic.
- **Adherence alerts:** if a patient misses three days of home exercise, the therapist gets a nudge and Danisa calls the patient.
- **Outcome measures:** short Urdu versions of NPRS, ODI (back), NDI (neck) and QuickDASH (arm), asked by voice at the first visit, at week 4 and at discharge. These are the numbers that sell the system to hospitals and insurers.
- **Discharge summary:** one click from SOAP notes plus measurements turns into a letter for the referring doctor.
- **Referral loop:** a doctor's WhatsApp referral becomes a booked patient. Danisa calls the patient and the doctor gets a progress update.

## Research (papers, grants)
- **Urdu medical speech benchmark** with consented clinic audio (see `bench/README.md`). The finding that commercial speech-to-text writes Urdu in Hindi script is the headline.
- **Urdu-script transcription fix:** a constrained transcriber, or Devanagari → Urdu transliteration, measured with character error rate (CER) on the benchmark.
- **Triage safety study:** sensitivity of rules plus model on real red-flag calls, reviewed by two physiotherapists (Cohen's κ).
- **Game-measured range of motion vs. goniometer:** a validity study for RBN-001 that makes the coach's numbers clinically credible.

## Scale (after 3 clinics)
- Multi-branch clinics; therapist logins with their own PINs and an audit log of who changed what
- Payments: JazzCash / Easypaisa deposit links to cut no-shows
- Pashto, Sindhi and Saraiki voices; a women-only clinic mode (female physiotherapist and female voice by default)
- Data export (CSV) and deletion requests from the staff app
- A move from the free Gemini tier to a paid plan, then a second provider as automatic backup
