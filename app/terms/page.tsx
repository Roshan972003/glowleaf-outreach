import { Legal } from "../legal";
export const metadata = { title: "Terms of Service · Glowleaf Outreach" };
export default function Terms() {
  return (
    <Legal title="Terms of Service">
      <p>Glowleaf Outreach is provided by Glowleaf Skincare for its own team. By signing in you agree to the following.</p>
      <ul>
        <li>Access is limited to approved accounts. Do not share your session or attempt to access data you are not approved for.</li>
        <li>You are responsible for the creator lists you upload and for having a legitimate reason to email those people. Use real addresses only when you intend to contact them.</li>
        <li>The app sends email from the Gmail account you connect, on your behalf, following the negotiation rules shown in the app. Review the pre-flight screen before sending.</li>
        <li>The service is provided as is, without warranties. We may change or discontinue it at any time.</li>
        <li>Respect opt-outs: if a creator asks not to be contacted, the app blocks further emails, and you must not work around that.</li>
      </ul>
    </Legal>
  );
}
