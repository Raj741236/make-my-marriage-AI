# Wedding team

Open **Team Members** from the dashboard. On small screens, open the navigation menu first. Each page uses the signed-in account’s current wedding.

| Page | Access | What to do |
| --- | --- | --- |
| `/team` | Admins and managers | View the roster. Admins also see email addresses and can remove a manager. |
| `/team?tab=invitations` | Admins | Check delivery, resend or cancel an unclaimed invitation. Expand Past invitations to see expired and canceled records. |
| `/team?tab=requests` | Admins | Approve or reject a family member who has accepted a link. |

The creator can send a partner invitation while the second admin slot is free. Partners join directly after accepting. Either admin can invite family. Managers see a read-only roster, including when opening an admin tab URL. Archived weddings are read-only. Avatars use initials until profile images are available.

## Delivery and decisions

If a background refresh fails temporarily, the team page keeps the last roster and any open invitation draft. Use **Try again** inside the dialog to refresh without retyping. The draft lives only in the open form. Losing access clears the form and roster. Leaving the team page during approval lets the server finish the decision without taking you away from the new page.

The UI checks the operation returned by a send or resend for a short period. Provider acceptance does not guarantee inbox delivery. If the result is unclear, use **Check status** or **Refresh team**. Check with the recipient before canceling a link that might have arrived. Resend replaces the previous link and requires a 60-second cooldown. Only the creator can resend a partner link.

A rejected request needs a fresh invitation. Removal ends access for the selected membership and preserves the account. If another administrator changes the invitation first, review the updated list before acting again. Switching back to the tab refreshes the team. There is no live subscription.

## Focused tests

Run Mailpit locally and provide the dedicated test connection in `.env.test.local`. Run the API checks and headed Chrome journeys with these commands.

```sh
npm run test:team:atlas
npm run test:e2e:headed -- --project=chrome invitation-acceptance.spec.ts team-management.spec.ts
```

The Playwright server uses local Mailpit and temporary accounts in `mmm_test`. The team test ages its own delivery timestamp after checking the disabled resend button. It deletes only its own records and messages. Escape should close the invitation dialog and restore focus to the button that opened it.

The automated removal check dispatches a focus event. To verify real tab activation, open a manager dashboard in a separate Chrome profile and switch to another tab. Remove that manager from the administrator profile. Returning to the manager dashboard should open onboarding without signing the user out.

Outside the test server, invitations use the configured development email provider. Use Mailpit for fictional recipients. See the [API design](../API%20Design.md#m03---family-member-management) for endpoint details.
