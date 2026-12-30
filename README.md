# SpamBeacon

*Spam & Abuse Reporting*

**Report spam. Help stop it at the source.**

SpamBeacon helps you review and report unwanted email to multiple spam and abuse reporting services from one convenient window.

![Chrome Web Store — Pre-release](docs/images/status/pre-release.svg)

## See SpamBeacon in action

Click the image below to watch a quick overview.

<p align="center">
  <a href="https://youtu.be/P7cjOsW3Y50"><img src="docs/images/store-thumbnail.webp" width="600" alt="Watch the SpamBeacon overview on YouTube (1:23)"></a>
</p>

Ready to get started? [Watch the step-by-step tutorial.](https://youtu.be/RoB9Ms9JcoA)

## How it works

Capture, paste, or import suspicious emails, review them, and submit reports to your chosen services.

<p align="center">
  <img src="docs/images/main.screenshot.webp" width="48%" alt="SpamBeacon review queue with one pending Spamhaus report and optional Spam.org and SpamCop controls">
  <img src="docs/images/settings.screenshot.webp" width="48%" alt="SpamBeacon settings with Spamhaus and Spam.org API key controls and optional webmail access enabled for Gmail, Outlook, and Yahoo Mail">
</p>

### Supported reporting services

| Service | Purpose | Reporting method |
| --- | --- | --- |
| [Spamhaus](#spamhaus) | Contribute to spam intelligence and filtering | API |
| [Spam.org](#spamorg-optional) (optional) | File trackable abuse complaints with service providers | API |
| [SpamCop](#spamcop-optional) (optional) | Help notify network administrators and contribute to spam blocking lists | Manual submission |

## Install

SpamBeacon requires a desktop browser based on Chromium 116 or later with Manifest V3 support.

1. Download the **extension ZIP** from the [latest release](https://github.com/seanwo/SpamBeacon/releases/latest) and extract it to a permanent folder.
2. Open your browser’s extensions page using the address below.
3. Enable **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`. If you cloned the repository, select its `extension` folder.
4. Pin SpamBeacon to the toolbar.

| Browser | Extensions page |
| --- | --- |
| Brave | `brave://extensions` |
| Chrome | `chrome://extensions` |
| Microsoft Edge | `edge://extensions` |
| Vivaldi | `vivaldi://extensions` |
| Opera | `opera://extensions` |

## Set up reporting

To get started, you only need a Spamhaus account and API key. Spam.org and SpamCop are optional. To submit complaints to Spam.org, you must configure both Spamhaus and Spam.org.

- **Spamhaus** — [Create an account](https://auth.spamhaus.org/), [get your API key](https://auth.spamhaus.org/account), and review the [terms](https://submit.spamhaus.org/terms-conditions/).
- **Spam.org (optional)** — [Create an account](https://spam.org/register), [get your API key](https://www.spam.org/api), and review the [terms](https://spam.org/tos) and [privacy policy](https://www.spam.org/privacy).
- **SpamCop (optional)** — [Create an account](https://members.spamcop.net/anonsignup.shtml). When signing in, choose how long you want to stay logged in to avoid repeated sign-ins. No API key or setup in SpamBeacon is required.

1. Click the **SpamBeacon toolbar icon**. On first use, review the privacy notice and select **I agree and continue** to enable SpamBeacon. Open **Settings** or click **Review Settings**.
2. Enter your Spamhaus API key and click **Save & Check Key**.
3. Accept the terms if you agree.
4. On a trusted computer, you can select **Remember on this device** to keep the key between browser sessions.
5. If you’re using Spam.org, repeat steps 2–4 with your Spam.org key. Click **Done** to return to the queue.

If a service rejects a saved key, **Key invalid** stays visible in Settings. Use **Check API** to recheck it, enter a replacement, or choose **Forget Key**. After restoring access, review and confirm any retries.

## Add messages

Each message must include the complete original headers and body and be no larger than 150 KB. Closing the review window clears the queue.

### Supported email providers

| Method | Compatibility |
| --- | --- |
| **Capture** | Gmail, Outlook (including Hotmail), and Yahoo Mail |
| **Paste source** | Any email provider or app that lets you copy the complete original message source |
| **Import .eml** | Gmail, iCloud Mail, Outlook, Proton Mail, and any other provider or app that exports the complete original as a UTF-8 .eml file |

### Capture from webmail

Capture is available for Gmail, Outlook, and Yahoo Mail. Open the email and display the original message source.

- **Gmail** — Choose **⋮ → Show original** and stay on the new tab.
- **Outlook** — Choose **⋯ → View → View message source**.
- **Yahoo Mail** — Choose **⋯ → View raw message**.

Keep the source tab active and choose how to add the message to your queue.

- **Temporary access** — Click the **SpamBeacon toolbar icon** in each source tab. No setup is needed.
- **Ongoing access (optional)** — The **Capture** button requires ongoing access, even after a toolbar capture. If asked, choose the provider open in the active tab and approve access. SpamBeacon then captures the original. You can leave SpamBeacon open beside your browser and click **Capture** for each new source tab.

In **Settings → Webmail access**, check a provider to allow ongoing access or uncheck it to revoke access. All three start unchecked on a fresh install. Changing Settings alone never captures a message.

If **Capture** cannot find the message source, use **Paste source** or, if your provider offers a download, **Import .eml**.

### Paste source

You can use **Paste source** with any email provider or app that lets you copy the complete original message source, including headers and body.

Click **Paste source** and paste the source into the box, or paste directly into the review window using <kbd>⌘V</kbd> (macOS) or <kbd>Ctrl+V</kbd> (Windows/Linux).

### Import .eml

You can use **Import .eml** with any email provider or app that lets you download the complete original email as a UTF-8 `.eml` file.

- **Gmail** — Open the message and choose **⋮ → Download message**.
- **iCloud Mail** — Open the message on iCloud.com and choose **⋯ → Download Message**.
- **Outlook** — Right-click the email and choose **Download**.
- **Proton Mail** — Open the message and choose **⋯ → Export** under the sender’s details.

Drag one or more `.eml` files into the review window, or click **Import .eml** → **Choose files**. If a multi-file import includes invalid files, select **Details** to see why.

**iCloud Mail and Proton Mail** require this method because their webmail source views show only the headers and omit the message body.

**Yahoo Mail** doesn’t offer a direct `.eml` download. Use **Capture** or **Paste source** instead.

For help with your webmail provider, click the information icon beside any of the three controls and choose **View webmail instructions**.

## Report spam

> **Important:** Reports include the complete original email, which may contain personal information and attachments. Review each message before submitting. Skip sensitive mail.

Reporting spam does not guarantee that the sender will be blocked or that similar messages will stop arriving.

### Spamhaus

Spamhaus treats submitted content as non-confidential and may share it with third parties.

Click **Submit Reports**, check the destinations and reasons, then click **Confirm Submission**. Keep the review window open until submission finishes. If a warning appears, select **Details** when available to see individual errors and status codes. If delivery is uncertain, check the relevant dashboard before retrying.

SpamBeacon checks your Spamhaus key once per confirmed batch, including retries for Spam.org alone. If the check fails, no emails are sent.

Each report includes the reason “I received this unsolicited email and suspect it is spam.”

To view your reports, select **Dashboard → [Spamhaus Dashboard](https://submit.spamhaus.org/dashboard/)**.

### Spam.org (optional)

Select **Also submit to Spam.org** only for messages you never subscribed to. Messages must be at least 100 bytes. Make your selection before clicking **Submit Reports**. Each complaint uses the reason **Not Subscribed**.

For each confirmed batch that includes Spam.org, SpamBeacon checks the key once with an empty request. If either key check fails, the entire batch stops before any email is sent. Select **Review Settings** to check or replace the key, then confirm the batch again. You can also uncheck Spam.org for messages that Spamhaus hasn’t accepted yet.

Spam.org may share the original with the sender and make the subject public.

To view your complaints, select **Dashboard → [Spam.org My Complaints](https://www.spam.org/complaints?f=mine)**.

### SpamCop (optional)

Use SpamCop for unsolicited bulk email. Click **Prepare SpamCop** to open SpamCop’s website. Sign in if needed, review the prefilled message, click **Process Spam**, and check the recipients before sending.

For SpamCop-only reports, remove the message from the SpamBeacon queue after preparing it and before submitting the batch.

SpamBeacon prepares messages up to approximately 50,000 characters for SpamCop, subject to any smaller limit imposed by the form. Larger messages may still be eligible for Spamhaus and Spam.org.

## Privacy & Security

SpamBeacon runs locally in your browser without analytics, advertising, or tracking. It does not send your emails or API keys to the developer.

- Messages stay in memory until you remove them or close the review window.
- API keys are stored in session memory by default. Selecting **Remember on this device** stores them in encrypted local storage instead.
- Reports go directly to the services you choose. SpamCop can access the email as soon as its form is filled.
- SpamBeacon does not monitor your inbox, modify your messages, or request your mailbox password.

Read the [Privacy Policy](PRIVACY.md) for details about data access, storage, and sharing.

### Browser permissions

Spamhaus is the only reporting site required at installation. Your browser may ask for optional access when you check a Spam.org key or prepare or retry a SpamCop report. You can revoke access in your browser’s extension settings.

Ongoing webmail access is optional. If you enable it, the browser grants permission to read and change data across the selected provider’s listed sites, including your inbox. SpamBeacon looks for message source only when you click **Capture** or the toolbar icon. It never monitors or changes your mailbox. Paste and import work without webmail access.

| Permission | Purpose |
| --- | --- |
| `activeTab` | Temporarily access the tab where you click the toolbar icon. |
| `scripting` | Capture message source and prefill SpamCop forms. |
| `storage` | Manage session keys and preferences. |
| `submit.spamhaus.org` | Check API access and submit reports. |
| `api.spam.org` | Optional access to check the Spam.org key and submit selected complaints. |
| `www.spamcop.net` and `members.spamcop.net` | Optional access to prefill SpamCop forms on either site. |
| `mail.google.com` | Optional Gmail capture access. |
| `outlook.live.com`, `outlook.office.com`, `outlook.office365.com`, and `outlook.cloud.microsoft` | Optional Outlook capture access (all four sites requested together). |
| `*.mail.yahoo.com` | Optional access to Yahoo Mail and its subdomains, where **View raw message** can open. |

## Reporting issues

Report bugs or suggest improvements through [GitHub Issues](https://github.com/seanwo/SpamBeacon/issues). **Never include original emails, API keys, credentials, or screenshots containing personal information.**

## Contact

For development and licensing questions, contact [developer@seanwolabs.com](mailto:developer@seanwolabs.com). You can encrypt your email using our [public key](docs/seanwolabs.asc).

**Fingerprint**

```text
380C B64B C364 AA0F 15A3  DD75 1FEC 22AB 4187 E3E5
```

[View on keys.openpgp.org](https://keys.openpgp.org/vks/v1/by-fingerprint/380CB64BC364AA0F15A3DD751FEC22AB4187E3E5)

## License

> SpamBeacon was built to solve a personal problem and is shared freely with the community. You're welcome to use, modify, and share it. The only reason for the commercial restriction is to prevent others from selling something I intended to give away for free.

SpamBeacon is available under the [MIT License](https://opensource.org/license/mit) with the [Commons Clause v1.0](https://commonsclause.com/). You need [separate permission](mailto:developer@seanwolabs.com) to sell SpamBeacon or offer a paid product or service whose value comes entirely or substantially from its functionality.

See [LICENSE](LICENSE) for the full terms.
