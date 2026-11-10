# Part B: Danisa on a real phone line

Patients in Pakistan phone or WhatsApp their clinic; they don't open websites. This folder sets up Danisa to:
- answer those calls;
- phone patients the evening before their appointment;
- call back people who asked for a call-back.

It uses [Dograh](https://github.com/dograh-hq/dograh) (open source, BSD-2) on a server you control.

```
Phone / WhatsApp ──► carrier (Twilio · WhatsApp Cloud API · local SIP trunk via Asterisk)
                          │  audio
                          ▼
              Dograh on your VPS  ── speech-to-text → Gemini → text-to-speech
                          │  HTTPS + X-Phone-Key
                          ▼
     REHABION worker (Cloudflare)  /phone/context · /phone/tool · /phone/done
     the same clinic data, slots and red-flag rules as the website
                          │
                          ▼
        clinic's Telegram · staff app (Today, Numbers)
```

## 1. A free server: Oracle Cloud "Always Free"
Dograh needs about **8 GB RAM and 4 CPUs**. Oracle's Always Free Ampere A1 server is the only free option that big: 4 ARM cores, 24 GB RAM, no time limit. Dograh's images support ARM (arm64), so it runs as is. Free tiers elsewhere (Google, AWS, Azure) give 1 GB, which is too small.

1. **Sign up** at cloud.oracle.com.
   - A card is needed to verify you. Always Free resources are not charged.
   - Pick a home region near Pakistan with A1 capacity: **Mumbai**, **Hyderabad** or **Jeddah**.
2. **Create the VM:** Compute → Instances → Create.
   - **Image:** Ubuntu 24.04
   - **Shape:** VM.Standard.A1.Flex, **4 OCPU, 24 GB**
   - **Networking:** a public IP
   - Add your SSH key.
   - "Out of capacity" is common. Try another availability domain, or try again later.
3. **Open the ports in the cloud console:** Networking → your VCN → Security List → Add ingress rules.
   - **TCP:** 80, 443, 3478, 5349
   - **UDP:** 3478, 5349, 49152–49200
4. **SSH in** and run the installer:
   ```sh
   curl -fsSLO https://rehabion.github.io/voice-gateway/setup-oracle.sh
   sudo bash setup-oracle.sh
   ```
   The installer:
   - adds swap;
   - opens the same ports in Ubuntu's own firewall (Oracle's image blocks them even after step 3);
   - installs Docker;
   - runs Dograh's own installer, which sets up HTTPS with a free sslip.io certificate.

   At the end it prints your dashboard URL, `https://<ip-with-dashes>.sslip.io`.
5. Open that URL and **create your account**. Then close sign-up so nobody else can: `sudo bash setup-oracle.sh lock`.
6. **Upkeep:**
   - `sudo bash setup-oracle.sh update` about once a month;
   - `sudo bash setup-oracle.sh status` when something seems wrong.

   Oracle may reclaim Always Free VMs that sit idle for a long time. A pilot with real calls is not idle.

## 2. Connect Dograh and the worker
1. In Dograh:
   - add the **Gemini key** (Google AI Studio);
   - create the agent exactly as in [danisa-agent.md](danisa-agent.md);
   - create an **API key**;
   - copy the agent's **UUID**.
2. On your laptop, in `ai-worker/`, set four secrets:
   ```sh
   npx wrangler secret put PHONE_KEY        # long random password; the same value goes in Dograh's credential
   npx wrangler secret put DOGRAH_URL       # https://<ip-with-dashes>.sslip.io
   npx wrangler secret put DOGRAH_API_KEY
   npx wrangler secret put DOGRAH_AGENT     # the agent UUID (used for reminder and call-back calls)
   ```
   Make a password with `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`.
3. The staff app's **Settings → Phone line** now says "connected". This adds:
   - a **📞 Danisa calls** button on appointments and call-backs;
   - the "phone the day before" switch.

## 3. A phone number: options for Pakistan
| Option | Inbound (patients call) | Outbound (reminders) | Cost / effort |
|---|---|---|---|
| **Dograh web call** | from a link | — | free; for testing and demos only |
| **WhatsApp Business calling** (Meta Cloud API) | ✅ patients call the clinic's WhatsApp number | ✗ (Dograh: inbound only) | Needs a verified Meta Business. Check Meta's current pricing for calls patients start. **The best fit for Pakistan.** |
| **Twilio** | ✗ (no Pakistani numbers) | ✅ calls Pakistani mobiles | Pay per minute. Check Twilio's Pakistan rates. Caller ID is foreign, so patients may not pick up. |
| **Local SIP trunk + Asterisk** | ✅ a normal Pakistani landline or UAN | ✅ local caller ID | Needs a provider licensed by PTA and an Asterisk 22 setup (Dograh's Asterisk ARI guide). The cheapest per minute once running. |

**Recommended path:**
1. Test with web calls.
2. Run the pilot on WhatsApp for inbound calls.
3. Make reminders by WhatsApp message from the staff app: the **WhatsApp** button on each appointment already does this, free.
4. Add a local SIP trunk once the clinic signs.

## 4. Safety and privacy
- **The safety net stays in the worker:**
  - `book_appointment` refuses red-flag complaints and alerts the clinic, whatever the phone model says;
  - a phone booking also can't take a slot that's already taken.
- **Recordings:** Dograh stores call recordings on *your* server (MinIO). The worker sends only a short summary to Telegram.
  - Decide how long to keep recordings and write it in the privacy policy.
  - Before keeping any, add a line to the greeting: "Calls may be recorded to improve the service."
- **Costs:**
  - outbound calls are capped at 60 per clinic per day (`maxCallsPerDay`);
  - reminder calls are off until the clinic turns them on;
  - the demo clinic never phones anyone.
- **If Dograh is down:** the website, the WhatsApp reminder button and the staff app all keep working. Only phone calls stop.
