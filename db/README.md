# PostgreSQL model

The private `studio` schema holds the studio's operational data. Apply migrations in filename order with `npm run migrate`. The migration runner takes a transaction-scoped advisory lock, records applied files, and rolls back the batch if a migration fails. Production migrations create no inventory, guests, appointments or admin accounts.

| Relation | Contents and access |
| --- | --- |
| settings | Single row of owner-controlled contact, calendar, notification, privacy and publication settings. Defaults provide contact booking. |
| admins | Supabase Auth user UUID mapped to an owner or manager role. Only the database operator provisions roles. |
| services, staff, assignments | Trilingual names and descriptions, RSD price, duration and cleanup/preparation buffers. A composite key assigns each service to each eligible barber once. |
| hours | One interval per ISO weekday and scope. A null staff ID means the studio. Multiple intervals represent a split shift. |
| holidays, blocks | A special date replaces the studio schedule. A timestamped block removes time for one barber or all staff. |
| appointments | An anonymous guest booking owns its contact fields, price/name/barber snapshot, start/end, occupied interval, status and idempotency key. Guest details stay in this private relation. |
| notices | Transactional outbox linked to an appointment, event, channel and version. Provider responses record acceptance or uncertainty. Reminders have a future due time. |
| assets | Approved, metadata-stripped WebP bytes, three captions, purpose, source and permission record. The public media endpoint selects published rows. |
| rate_limits, audit | Short-lived keyed counters and operational actions. Audit records contain the action, record ID and optional authorized actor. |
| migrations | Files installed by the migration runner. |

### Booking

The slots function intersects the studio's hours with the assigned barber's hours. It applies day overrides, buffers, time blocks, active bookings, lead time and booking horizon. It generates real instants within the Europe/Belgrade business day. The database stores event timestamps as timestamptz. Calendar days have the date type.

A booking or schedule write takes the same short transaction lock. The server reruns the slot query inside that transaction, then persists the appointment, audit entry and notification events together. Independently, PostgreSQL excludes overlapping half-open occupied ranges for the same staff member in pending, confirmed or completed status. Adjacent occupied ranges can share an endpoint. Cancelling an appointment releases its slot.

A unique guest request UUID deduplicates retries. The private management token contains an appointment ID and a keyed signature. Its URL fragment stays out of ordinary page requests and referrer headers. Management calls send it in the request body. Public slot responses contain times only.

### Access and reporting

Row-level security is enabled on the private tables and public table/function privileges are revoked. Public browsers call the limited Next API. Server-side database credentials are used only after validation and, for administrative operations, an Auth and role check. Keep the private schema outside the Supabase REST schema list.

The reporting function counts appointments over a local date range. Occupancy uses occupied appointment time intersected with scheduled capacity after blocks. Cancellation rate divides cancelled appointments by all bookings in the period. Returning clients count completed visits linked by a normalized phone number within retained history. Empty denominators yield a blank percentage. Historic occupancy reflects the currently retained working schedule for those weekdays.

Retention cleanup runs with the notification worker. It deletes old appointments and their dependent events after the configured period, expires rate counters and prunes old audit metadata.
