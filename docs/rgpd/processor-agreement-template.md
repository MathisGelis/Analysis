# Data processing agreement between the operator and a club (template, art. 28)

**Template for the legal adviser.** It only holds if the roles are settled (issue #110): this text assumes the **club is the
controller** of its squad data (players, injuries, sessions, plans, comments) and the **operator is its processor**. For
the scouting activity on public match sheets the operator may be controller: that is covered in
`inter-club-scouting-dossier.md`, not here. Cells in `[ ]` are to fill or decide.

## 1. Parties

- Controller: `[club name, legal form, address, representative]`.
- Processor: `[operator name, legal form, address, representative]` (see the legal notice page).
- Contact for data protection: controller `[ ]`, processor `[LEGAL_CONTACT_RGPD]`.

## 2. Subject, duration and nature

The processor hosts and runs the Foot Analytics application for the controller: storage, display to the controller's
accounts, computation of indicators, import of match sheets, exports. Duration: the term of the service contract `[ ]`.

## 3. Data and people

- Data: identity and sports data of the squad, attendance, injury availability (zone, severity, status, dates; no
  diagnosis), staff comments, load estimates; staff accounts.
- People: players of the controller, including minors; staff users.

## 4. Obligations of the processor

1. Process data only on the documented instructions of the controller (the use of the application is an instruction),
   and tell the controller if an instruction seems to breach the law.
2. Ensure that people authorised to process the data are bound by confidentiality.
3. Apply the security measures of `security-policy.md` (access control by club, encryption in transit, row-level security,
   audit log, rate limits, retention purge). `[adapt after the legal review]`
4. Sub-processors: general authorisation for the providers listed in `register-of-processing.md` (hosting, database);
   the processor informs the controller of any change `[notice period: ]` and imposes the same obligations on them.
   Transfers outside the EU only with the guarantees of chapter V: `[TO VERIFY]`.
5. Help the controller answer rights requests: export, erasure and objection tools exist (`/admin/droits`, register with a
   one-month deadline); the processor forwards any request it receives within `[ ]` days.
6. Notify the controller of a personal data breach without undue delay and within `[48]` hours of becoming aware, with the
   information of art. 33(3) (procedure in `breach-register.md`).
7. Help with impact assessments and prior consultation (`dpia-draft.md`).
8. At the end of the service, return or delete the controller's data within `[ ]` days, and delete copies (the retention
   purge and the erasure tool are the means), unless the law requires keeping them.
9. Make available the information needed to show compliance and allow audits `[conditions: ]`.

## 5. Obligations of the controller

Provide lawful data; inform the players and their parents (the public page "Players and parents" may be used); get the
consents or rely on the legal basis it chooses for health data `[TO DECIDE]` (issue #112); enter in injury fields only
availability, no diagnosis; do not base an important decision about a player on the computed estimates alone and do not use
them in a discriminatory way (also in the terms of use).

## 6. Liability, law, signatures

`[liability clauses, French law, jurisdiction, signatures, date]`.
