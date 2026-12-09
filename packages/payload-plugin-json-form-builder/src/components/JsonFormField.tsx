import type { JSONFieldServerComponent } from "payload";
import type { ComponentProps } from "react";
import { serverOf } from "../field/index.js";
import { JsonFormClient } from "./JsonFormClient.js";

type Props = ComponentProps<JSONFieldServerComponent> & {
  library?: boolean;
  rows?: boolean;
  shares?: boolean;
};

export const JsonFormField = async ({
  library,
  shares,
  clientField,
  path,
  permissions,
  readOnly,
  req,
  rows,
  schemaPath,
}: Props) => (
  <JsonFormClient
    field={clientField}
    library={Boolean(library)}
    mayBuild={await serverOf(req).mayBuild(req)}
    shares={Boolean(shares)}
    path={path}
    permissions={permissions}
    readOnly={readOnly}
    rows={Boolean(rows)}
    schemaPath={schemaPath}
  />
);
