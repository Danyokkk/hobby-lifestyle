import { LegalPage } from "../legal";

export const metadata = { title: "Terms" };

export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="11 December 2026">
      <p>By using Hobby Lifestyle you agree to these terms.</p>
      <h2>The service</h2>
      <p>Hobby Lifestyle is a free tool that plans hobby practice with the help of AI. Plans and advice are suggestions: practise safely, listen to your body, and use common sense, especially for physical activities.</p>
      <h2>Your account</h2>
      <p>Keep your sign-in safe. Personal tokens for the MCP server and CLI give access to your plan; revoke them in Connections if they leak.</p>
      <h2>Acceptable use</h2>
      <p>Do not misuse the service, try to break it, or use it to harm others.</p>
      <h2>Changes and availability</h2>
      <p>We improve the app often and may change features. We aim for it to be available all the time but cannot promise it.</p>
      <h2>Liability</h2>
      <p>The service is provided as is, without warranty, to the extent the law allows.</p>
    </LegalPage>
  );
}
