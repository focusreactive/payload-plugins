import { TrackPage } from "@focus-reactive/payload-plugin-analytics/client";
import { headers as getHeaders } from "next/headers.js";
import Image from "next/image";
import { getPayload } from "payload";

import config from "@/payload.config";
import { AnalyticsDemo } from "./AnalyticsDemo";
import { SYNTHETIC_REFS } from "./SYNTHETIC_REFS";
import "./styles.css";

export default async function HomePage() {
  const headers = await getHeaders();
  const payloadConfig = await config;
  const payload = await getPayload({ config: payloadConfig });
  const { user } = await payload.auth({ headers });
  const editor = user?.collection === "users" ? user : null;

  const fileURL = `vscode://file/${import.meta.filename}`;

  return (
    <div className="home">
      <TrackPage pageRef={SYNTHETIC_REFS.home} locale="en" />
      <div className="content">
        <picture>
          <source srcSet="https://raw.githubusercontent.com/payloadcms/payload/main/packages/ui/src/assets/payload-favicon.svg" />
          <Image
            alt="Payload Logo"
            height={65}
            src="https://raw.githubusercontent.com/payloadcms/payload/main/packages/ui/src/assets/payload-favicon.svg"
            width={65}
          />
        </picture>
        {editor ? <h1>Welcome back, {editor.email}</h1> : <h1>Welcome to your new project.</h1>}
        <div className="links">
          <a
            className="admin"
            href={payloadConfig.routes.admin}
            rel="noopener noreferrer"
            target="_blank"
          >
            Go to admin panel
          </a>
          <a
            className="docs"
            href="https://payloadcms.com/docs"
            rel="noopener noreferrer"
            target="_blank"
          >
            Documentation
          </a>
        </div>
        <AnalyticsDemo />
      </div>
      <div className="footer">
        <p>Update this page by editing</p>
        <a className="codeLink" href={fileURL}>
          <code>app/(frontend)/page.tsx</code>
        </a>
      </div>
    </div>
  );
}
