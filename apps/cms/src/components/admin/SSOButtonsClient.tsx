"use client";

import { Button, toast, useTranslation } from "@payloadcms/ui";
import { KeyRound, Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import React, { useState } from "react";

import type { LoginProvider, LoginProviderId } from "@/lib/auth/oidc/loginProviders";

const spinKeyframes = `
@keyframes sso-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
`;

const LOGO_SIZE = 18;

function GoogleLogo() {
  return (
    <svg aria-hidden width={LOGO_SIZE} height={LOGO_SIZE} viewBox="0 0 48 48">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

function MicrosoftLogo() {
  return (
    <svg aria-hidden width={LOGO_SIZE} height={LOGO_SIZE} viewBox="0 0 23 23">
      <path fill="#F25022" d="M1 1h10v10H1z" />
      <path fill="#7FBA00" d="M12 1h10v10H12z" />
      <path fill="#00A4EF" d="M1 12h10v10H1z" />
      <path fill="#FFB900" d="M12 12h10v10H12z" />
    </svg>
  );
}

const LOGOS: Record<LoginProviderId, () => React.ReactElement> = {
  google: GoogleLogo,
  microsoft: MicrosoftLogo,
  oidc: () => <KeyRound aria-hidden style={{ height: LOGO_SIZE, width: LOGO_SIZE }} />,
};

export function SSOButtonsClient({ providers }: { providers: LoginProvider[] }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const error = searchParams.get("error");

  const signIn = (provider: LoginProvider) => {
    if (!provider.connected) {
      toast.info(t("sso:notConnected" as never, { provider: provider.name }));
      return;
    }
    setLoading(true);
    const url = new URL(window.location.href);
    url.searchParams.delete("error");
    router.replace(url.pathname + url.search);
    window.location.href = "/api/auth/oidc";
  };

  return (
    <div style={{ marginTop: 12 }}>
      {error ? (
        <div
          role="alert"
          style={{
            background: "var(--theme-error-500)",
            borderRadius: "var(--border-radius-m)",
            color: "var(--theme-elevation-0)",
            fontSize: 13,
            marginBottom: 12,
            padding: "8px 12px",
          }}
        >
          Single sign-on failed. Ask an administrator to check that your account may sign in.
        </div>
      ) : null}

      <div style={{ alignItems: "center", display: "flex", gap: 12, marginBottom: 12 }}>
        <div style={{ background: "var(--theme-elevation-150)", flex: 1, height: 1 }} />
        <div style={{ color: "var(--theme-text)", fontSize: 12, opacity: 0.7 }}>
          {t("sso:dividerLabel" as never)}
        </div>
        <div style={{ background: "var(--theme-elevation-150)", flex: 1, height: 1 }} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {providers.map((provider) => {
          const Logo = LOGOS[provider.id];
          const isLoading = loading && provider.connected;
          return (
            <Button
              key={provider.id}
              size="large"
              buttonStyle="secondary"
              iconStyle="without-border"
              disabled={loading}
              margin={false}
              extraButtonProps={{ style: { width: "100%" } }}
              onClick={() => signIn(provider)}
            >
              <span
                style={{
                  alignItems: "center",
                  display: "flex",
                  gap: 10,
                  justifyContent: "center",
                  width: "100%",
                }}
              >
                {isLoading ? (
                  <>
                    <Loader2
                      aria-hidden
                      style={{
                        animation: "sso-spin 1s linear infinite",
                        height: LOGO_SIZE,
                        width: LOGO_SIZE,
                      }}
                    />
                    <style>{spinKeyframes}</style>
                  </>
                ) : (
                  <Logo />
                )}
                <span>
                  {isLoading
                    ? t("general:loading")
                    : t("sso:signInWith" as never, { provider: provider.name })}
                </span>
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
