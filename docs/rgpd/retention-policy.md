# Retention policy

Principle: keep a datum as long as its purpose requires, no longer. Every duration is configurable by environment variable
and reviewed once a year (December). The daily purge (`features/conservation`) applies it and traces counts only.
The full table with reasons and the person who decided is in `SECURITE-RGPD.md`, section "Justification des durées" (source
of truth); this file lists it for the legal adviser. **Decisions are the operator's, dated 17 Dec 2026, to be validated.**

| Data | Duration | Reason in one line |
|---|---|---|
| Injuries (availability only) | end of the season of the injury + 1 year; a running injury is never purged | shortest period that still shows a relapse from one season to the next |
| Names, licences and reasons on match sheets and live events (including player ids) | removed after 5 seasons | sports history and preparation against a known opponent; scores stay |
| After-match reviews, observations, game plans, invitations of old matches | deleted after 5 seasons | same purpose |
| Scouting reports | deleted after 5 seasons | an evaluation ages fast |
| Player record without match, team or injury | anonymised after 5 seasons | no remaining purpose |
| Staff accounts | deactivated after 12 months idle, deleted 12 months later; administrators reviewed yearly | an unused account is a security risk |
| Sessions | 30 days without activity | limits the life of a stolen token |
| Audit log | 12 months | investigate recent incidents; deliberately short (IP addresses) |
| Rights requests register | 3 years after closure | prove the deadlines were met |
| Suppression markers (keyed hashes) | 5 years | stop an erased name from coming back with a re-import |
| Live invitations | 30 days after expiry | the link and its label are useless afterwards |
| Named lists in AI training results | 90 days | useful only to understand a recent model |
| Coaches and referees on match sheets | while the service is used | public competition data, to be confirmed by the adviser |
| AI model weights and measures | while the service is used | numeric, no personal data; revisit with the shared-model decision (#93) |

To decide with the adviser: whether the injury duration can be shorter still, the audit log duration (12 months), the
treatment of coaches and referees, and the first deployment of the purge in simulation mode.
