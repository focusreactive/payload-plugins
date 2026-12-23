"use client";

import {
  Button,
  FullscreenModal,
  PopupList,
  SelectInput,
  TextInput,
  toast,
  useAuth,
  useConfig,
  useDocumentInfo,
  useLocale,
  useModal,
  useTranslation,
} from "@payloadcms/ui";
import { requests } from "@payloadcms/ui/shared";
import { formatAdminURL } from "payload/shared";
import { type ChangeEvent, useState } from "react";

import { EVERY_LOCALE } from "../../constants";
import { type DocumentId, idOf, isRecord, TENANT_FIELD } from "../../documentValues";
import { localeCodesOf } from "../../pageTemplates/localeCodes";
import { snapshotOf } from "../../pageTemplates/snapshot";
import type { CapturedField, Row } from "../../pageTemplates/types";
import { usePageTemplatesConfig } from "./usePageTemplatesConfig";

interface SaverProps {
  templatesSlug: string;
  collectionSlug: string;
  id: DocumentId;
  tenant: DocumentId | undefined;
  captured: CapturedField[];
  canOverwrite: boolean;
}

interface Template {
  id: string;
  name: string;
}

const JSON_HEADERS = { "Content-Type": "application/json" };

const templatesOf = (body: unknown): Template[] =>
  isRecord(body) && Array.isArray(body.docs)
    ? body.docs.filter(isRecord).flatMap((doc) => {
        const id = idOf(doc.id);
        if (id === undefined) return [];
        return [{ id: String(id), name: typeof doc.name === "string" ? doc.name : String(id) }];
      })
    : [];

const failureOf = async (response: Response): Promise<Error> => {
  const body: unknown = await response.json().catch(() => undefined);
  const [first] = isRecord(body) && Array.isArray(body.errors) ? body.errors : [];
  const message = isRecord(first) && typeof first.message === "string" ? first.message : "";
  return new Error(message || response.statusText || String(response.status));
};

const succeeded = async (response: Response): Promise<unknown> => {
  if (!response.ok) throw await failureOf(response);
  return response.json();
};

function PageTemplateSaver({
  templatesSlug,
  collectionSlug,
  id,
  tenant,
  captured,
  canOverwrite,
}: SaverProps) {
  const { config, getEntityConfig } = useConfig();
  const { code: locale } = useLocale();
  const { openModal, closeModal } = useModal();
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [overwritten, setOverwritten] = useState<Template>();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [saving, setSaving] = useState(false);

  const modalSlug = `presets-save-page-template-${collectionSlug}-${id}`;
  const localeCodes = localeCodesOf(config.localization);
  const editorLocale = localeCodes ? locale : undefined;
  const apiURL = (path: `/${string}`) => formatAdminURL({ apiRoute: config.routes.api, path });
  const templatesHaveTenant = Boolean(
    getEntityConfig({ collectionSlug: templatesSlug })?.fields.some(
      (field) => "name" in field && field.name === TENANT_FIELD
    )
  );
  const templatesTenant = templatesHaveTenant ? tenant : undefined;

  const loadTemplates = async () => {
    const response = await requests.get(apiURL(`/${templatesSlug}`), {
      params: {
        depth: 0,
        pagination: false,
        select: { name: true },
        where: {
          collection: { equals: collectionSlug },
          ...(templatesTenant !== undefined && { [TENANT_FIELD]: { equals: templatesTenant } }),
        },
        ...(editorLocale && { locale: editorLocale }),
      },
    });
    setTemplates(response.ok ? templatesOf(await response.json()) : []);
  };

  const open = async () => {
    setName("");
    setOverwritten(undefined);
    setTemplates([]);
    openModal(modalSlug);
    if (canOverwrite) await loadTemplates().catch(() => setTemplates([]));
  };

  const readDocument = async (): Promise<Row> => {
    const response = await requests.get(apiURL(`/${collectionSlug}/${id}`), {
      params: { depth: 0, draft: true, ...(localeCodes && { locale: EVERY_LOCALE }) },
    });
    const document = await succeeded(response);
    return isRecord(document) ? document : {};
  };

  const write = (document: Row) => {
    const content = snapshotOf(document, captured, localeCodes);
    if (overwritten) {
      return requests.patch(apiURL(`/${templatesSlug}/${overwritten.id}`), {
        body: JSON.stringify({ content }),
        headers: JSON_HEADERS,
      });
    }
    const ofTheDocument = idOf(document[TENANT_FIELD]);
    const query = editorLocale ? `?locale=${encodeURIComponent(editorLocale)}` : "";
    return requests.post(apiURL(`/${templatesSlug}${query}`), {
      body: JSON.stringify({
        name: name.trim(),
        collection: collectionSlug,
        content,
        ...(ofTheDocument !== undefined && { [TENANT_FIELD]: ofTheDocument }),
      }),
      headers: JSON_HEADERS,
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      await succeeded(await write(await readDocument()));
      toast.success(
        t("presetsPlugin:pageTemplates:saved" as never, { name: overwritten?.name ?? name.trim() })
      );
      closeModal(modalSlug);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      toast.error(t("presetsPlugin:pageTemplates:saveFailed" as never, { message }));
    } finally {
      setSaving(false);
    }
  };

  const chooseTemplate = (option: unknown) => {
    const chosen = isRecord(option) ? String(option.value) : undefined;
    setOverwritten(templates.find((template) => template.id === chosen));
  };

  const canSave = !saving && (overwritten !== undefined || name.trim() !== "");

  return (
    <>
      <PopupList.Button onClick={open}>
        {t("presetsPlugin:pageTemplates:saveMenuItem" as never)}
      </PopupList.Button>
      <FullscreenModal className="confirmation-modal" closeOnBlur={false} slug={modalSlug}>
        <div className="confirmation-modal__wrapper">
          <div className="confirmation-modal__content">
            <h1>{t("presetsPlugin:pageTemplates:saveHeading" as never)}</h1>
            <p>{t("presetsPlugin:pageTemplates:saveNote" as never)}</p>
            <TextInput
              path="pageTemplateName"
              label={t("presetsPlugin:pageTemplates:nameLabel" as never)}
              value={overwritten?.name ?? name}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
              readOnly={overwritten !== undefined}
            />
            {templates.length > 0 && (
              <SelectInput
                name="pageTemplateOverwritten"
                path="pageTemplateOverwritten"
                label={t("presetsPlugin:pageTemplates:overwriteLabel" as never)}
                placeholder={t("presetsPlugin:pageTemplates:overwriteNone" as never)}
                options={templates.map((template) => ({
                  label: template.name,
                  value: template.id,
                }))}
                value={overwritten?.id}
                onChange={chooseTemplate}
              />
            )}
          </div>
          <div className="confirmation-modal__controls">
            <Button
              buttonStyle="secondary"
              disabled={saving}
              onClick={() => closeModal(modalSlug)}
              size="large"
              type="button"
            >
              {t("general:cancel")}
            </Button>
            <Button disabled={!canSave} onClick={save} size="large">
              {t(
                (saving
                  ? "presetsPlugin:pageTemplates:saving"
                  : "presetsPlugin:pageTemplates:save") as never
              )}
            </Button>
          </div>
        </div>
      </FullscreenModal>
    </>
  );
}

export function SaveAsPageTemplate() {
  const pageTemplates = usePageTemplatesConfig();
  const { id, collectionSlug, savedDocumentData } = useDocumentInfo();
  const { permissions } = useAuth();
  const captured = collectionSlug ? pageTemplates?.collections[collectionSlug] : undefined;
  if (!pageTemplates || !collectionSlug || !captured || id === undefined) return null;
  const rights = permissions?.collections?.[pageTemplates.slug];
  if (!rights?.create) return null;
  return (
    <PageTemplateSaver
      templatesSlug={pageTemplates.slug}
      collectionSlug={collectionSlug}
      id={id}
      tenant={idOf(savedDocumentData?.[TENANT_FIELD])}
      captured={captured}
      canOverwrite={Boolean(rights.update)}
    />
  );
}
