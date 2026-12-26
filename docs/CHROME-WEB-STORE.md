# SpamBeacon · Chrome Web Store

## Store listing

The [manifest](../extension/manifest.json) supplies the name and summary. The other fields appear in the [Store listing tab](https://developer.chrome.com/docs/webstore/cws-dashboard-listing).

| Field | Value |
| --- | --- |
| Name | SpamBeacon |
| Summary (short description) | Report spam. Help stop it at the source. Review and report unwanted email to multiple spam and abuse reporting services. |
| [Category](https://developer.chrome.com/docs/webstore/best-practices) | Privacy & Security |
| Language | English |
| Homepage URL | https://seanwolabs.com/spambeacon |
| Support URL | https://seanwolabs.com/spambeacon/issues |

### Detailed description

```text
Review and report unwanted email to multiple spam and abuse reporting services from one convenient window. Queue several emails, inspect each original, and check which reports succeeded or need another try.

Add messages
• Capture — Available for Gmail, Outlook.com (Hotmail), and Yahoo Mail. Open the original message source and click the toolbar icon for temporary access. Enable optional ongoing webmail access to use the Capture button.
• Paste source — Works with any email provider or app that lets you copy the complete original message source, including headers and body.
• Import .eml — Works with Gmail, iCloud Mail, Outlook.com (Hotmail), Proton Mail, and any other provider or app that exports complete original emails as UTF-8 .eml files. This is the only supported method for iCloud Mail and Proton Mail. Yahoo Mail users can use Capture or Paste source.

Supported reporting services
• Spamhaus — Review the queued messages and confirm the batch to send them to Spamhaus. You’ll need a Spamhaus account and API key.
• Spam.org — Add a Spam.org API key alongside your Spamhaus key to file complaints for individual messages. Select only messages you never subscribed to. Each message must be at least 100 bytes. Spam.org may share the email with the sender and make the subject public.
• SpamCop — Choose Prepare SpamCop to fill its web form. SpamCop can read the email as soon as the form is filled. You review and submit it on SpamCop’s site. For SpamCop alone, remove the message from the queue before submitting a batch.

Protect your privacy
Reports include the complete original email, including headers and attachments. Skip sensitive mail. Each API key goes only to its service to check access and authenticate reports. Closing the window clears the local queue.

Ongoing webmail access is optional. You can allow it for individual providers through Capture or Settings → Webmail access. This grants permission to read and change data across the selected provider’s supported sites, including your inbox. Uncheck the provider in Settings to revoke access. After you accept the first-use privacy notice, SpamBeacon checks for message source only when you click Capture or the toolbar icon. It never monitors or changes your inbox.

Reporting cannot guarantee that a sender will be blocked or that spam will stop.
```

## Privacy practices

These answers map the [extension manifest](../extension/manifest.json) and [privacy policy](../PRIVACY.md) to the [Chrome Web Store privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy).

### 1. Single purpose description

```text
SpamBeacon helps users review and report suspected spam. Users capture an original email from a supported webmail provider, paste its source, or import an .eml file. They review each message and choose which supported reporting services receive it through API or manual submission.
```

### 2. Permission justification

#### activeTab

```text
Clicking the toolbar icon lets SpamBeacon check the active tab’s address and read visible or selected original message source on supported webmail sites. Users can capture mail without granting ongoing webmail access.
```

#### scripting

```text
After the user accepts the privacy notice, clicking Capture or the toolbar icon runs a bundled script only when the active tab matches a supported webmail site and access is available. After a Capture permission request, SpamBeacon rechecks the tab and selected provider before reading. The script verifies the site and reads the visible or selected original message source for review. When the user chooses Prepare SpamCop, bundled code checks for a signed-in page and an empty reporting form, then fills it with the selected email. SpamCop can read the email immediately. The user reviews and submits the form on SpamCop.
```

#### storage

```text
SpamBeacon uses chrome.storage.session for API keys during the browser session and chrome.storage.local for the privacy acknowledgement and each service’s terms acceptance. If the user chooses Remember on this device, SpamBeacon stores the key encrypted in local IndexedDB. The email queue stays in window memory.
```

#### Host permissions

```text
Required reporting host
https://submit.spamhaus.org/* — Verify the API key using account submission counts, retrieve reporting categories with the same key, and send confirmed reports.

Optional reporting hosts
https://api.spam.org/* — Request access on Save & Check Key or Check API for Spam.org. Check the key with an empty request in Settings and once per confirmed batch that includes Spam.org. Send only selected, confirmed complaints.
https://www.spamcop.net/* and https://members.spamcop.net/* — Request both sites on Prepare SpamCop or Retry SpamCop. Verify sign-in and fill an empty reporting form on either site with the original email. The user submits it manually.

Optional webmail hosts
Optional webmail access lets Capture read the original message from the active source tab on request. Users grant access per provider in Capture or Settings and can revoke it in Settings.

https://mail.google.com/* — Read Gmail’s Show original view.
https://outlook.live.com/* — Read message source in Outlook.com (Hotmail).
https://outlook.office.com/* and https://outlook.office365.com/* — Read message source on both Microsoft 365 Outlook sites.
https://*.mail.yahoo.com/* — Read Yahoo Mail’s View raw message page. Yahoo can open it on a separate subdomain such as cloud-apis.mail.yahoo.com. SpamBeacon checks the raw-message path before reading a subdomain page.
```

#### Remote code

**No.**

```text
All executable code ships with SpamBeacon. The extension reads API responses as data and runs only bundled scripts for capture and form preparation. It does not download or execute remote code.
```

### 3. Data usage

The selections follow [Google’s data categories](https://developer.chrome.com/static/docs/webstore/cws-dashboard-privacy/image/screenshot-data-certifi-1955439870c37.png).

| Category | Select | Why |
| --- | --- | --- |
| Personally identifiable information | Yes | Original headers include sender and recipient addresses and may include names. |
| Health information | No | No feature requests or extracts health records. |
| Financial and payment information | No | No feature requests or extracts financial or payment records. |
| Authentication information | Yes | Users supply API keys for authentication with the corresponding service. |
| Personal communications | Yes | Reports include complete emails, including headers, bodies, and attachments. |
| Location | No | SpamBeacon does not look up the user’s IP address or determine their location. Routing IP addresses in original email headers are included under personal communications. |
| Web history | No | SpamBeacon checks individual tab addresses for capture and form safety. It does not build or transmit a browsing history. |
| User activity | No | SpamBeacon does not track clicks, scrolling, keystrokes, or browsing behavior. |
| Website content | Yes | Capture reads message source displayed in webmail. SpamCop preparation inspects the reporting page. |

#### [Limited Use certifications](https://developer.chrome.com/docs/webstore/program-policies/limited-use)

- SpamBeacon does not sell user data. Transfers to reporting providers support user-directed spam reporting.
- All uses and transfers serve that single purpose.
- No data is used or shared for lending or credit decisions.

### 4. Privacy policy URL

```text
https://seanwolabs.com/spambeacon/privacy
```

[Chrome Web Store User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
