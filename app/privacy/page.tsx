import { Legal } from "../legal";
export const metadata = { title: "Privacy Policy · Glowleaf Outreach" };
export default function Privacy() {
  return (
    <Legal title="Privacy Policy">
      <p>Glowleaf Outreach is an internal tool that helps Glowleaf Skincare email creators about collaborations and read their replies. This page explains what it does with data.</p>
      <h2>Google user data</h2>
      <ul>
        <li><b>Sign-in:</b> we read your Google account email address only to check it against the list of approved users.</li>
        <li><b>Gmail access</b> (only if an approved user connects it): the app sends outreach emails from the connected account, reads unread inbox messages <em>only from creators listed in the uploaded workbook</em>, and marks those messages as read. Messages from anyone else are never opened beyond their sender and subject, are never replied to and are left unread.</li>
        <li>Gmail data is used only to run these negotiations. It is not used for advertising, not sold, and not shared with third parties.</li>
      </ul>
      <h2>What we store</h2>
      <ul>
        <li>The Google access/refresh tokens for the connected account, the uploaded creator details (name, email, fees), email content exchanged with those creators, and an audit log of messages seen.</li>
        <li>Data is held in a managed Redis database (Upstash) and served from Vercel. Nothing is sent to analytics or advertising services.</li>
        <li>If an Anthropic API key is configured, the text of an unclear creator reply may be sent to Anthropic to classify it. Otherwise no text leaves the app.</li>
      </ul>
      <h2>Your choices</h2>
      <ul>
        <li>Disconnect Gmail any time in Settings, and revoke access at <a className="underline" href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.</li>
        <li>Creators can ask not to be contacted again; the app then blocks all future emails to them.</li>
        <li>To have stored data deleted, open an issue on the project&apos;s GitHub repository or contact the Glowleaf team.</li>
      </ul>
      <p>The app&apos;s use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.</p>
    </Legal>
  );
}
