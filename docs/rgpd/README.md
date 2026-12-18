# GDPR files (drafts for legal review)

These drafts are prepared from the code and from `SECURITE-RGPD.md` (the technical source of truth). They are **not legal
advice**: every cell marked `[TO DECIDE]` or `[TO VERIFY]` needs the publisher or the legal adviser. Nothing here has been
validated by a lawyer. When the code changes, update the file that describes it (the technical file wins in case of doubt).

| File | Dossier | Content |
|---|---|---|
| `register-of-processing.md` | A | Register of processing activities (art. 30): purpose, data, people, **two legal-basis columns**, retention, recipients, host |
| `dpia-draft.md` | A | Data protection impact assessment (AIPD / DPIA), pre-filled from the code |
| `security-policy.md` | A | Security measures as implemented, with the open operator tasks |
| `retention-policy.md` | A | Durations, reasons, who decided |
| `processor-agreement-template.md` | A | Data processing agreement template for clubs (art. 28), with blanks |
| `breach-register.md` | A | Procedure and register of personal data breaches (art. 33) |
| `inter-club-scouting-dossier.md` | B | Separate dossier for the inter-club scouting activity: register, legal basis and balancing test, information of players, scoring policy, contestation, analysis of the FFF sources |

## Open decisions that block validation

1. **Roles** (issue #110): who is controller and who is processor, per activity. Dossier A assumes nothing; Dossier B
   describes the operator as the likely controller for the scouting activity.
2. **Legal bases** (issue #112): general basis and health exception for injury and fatigue data. The register has two
   columns for this on purpose.
3. **Transfers** (issue #111): hosting providers are US companies operating in the EU; guarantees to be verified.
4. **DPO, AIPD sign-off, FFF and HDS questions** (issue #113).
5. **Two scouting modes** (issue #99) and **shared AI model** (issue #93): decisions to take together; the AI and the
   inter-club parts are written for the current behaviour and will change with them.
6. **Do not sell the inter-club mode** before Dossier B is validated.
