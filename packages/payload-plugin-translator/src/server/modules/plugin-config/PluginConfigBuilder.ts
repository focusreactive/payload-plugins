import type { Config, Endpoint } from "payload";

import type { TranslatorAccess } from "../../../types/TranslatorAccess.types";
import type { RawPayloadComponentExport } from "../../../types/PayloadComponentExport";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap";
import type { LanguageTable } from "../../../traversal/index";
import type { ConfigModifier } from "../../../types/ConfigModifier";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index";
import type { TaskRunnerFactory } from "../task-runner/index";
import type { RunRecordStoreFactory } from "../runs/index";
import type { TranslatorSettings } from "../../../settings";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types";

import { applyComponents } from "./applyComponents";
import type { GuardedEntry } from "./GuardedEntry.types";
import { attachComponents, componentsNeeding, refuseUnmetNeeds } from "./attachComponents";
import type { AttachedComponent } from "./Contribution.types";
import type { RightTable } from "./RightTable";
import type { TranslationComponent } from "./TranslationComponent.interface";
import { hostEndpointsAreCompared, withoutRoutesTheHostOverrides } from "./hostCoverage";
import { refuseAnOverlap } from "./routeOverlap";
import type { RouteCutOff } from "./RouteCutOff";
import { RouterDispatch } from "./RouterDispatch";
import type { OwnedRoute } from "./routerDispatchClash.types";
import type { BuiltInInternals, ConfigTimeContext, ProvenanceAccess } from "./types";

/** What a provider made last may read: the config every modifier has written, and the plugin's own routes. */
type AppliedConfig = {
  config: Config;
  endpoints: readonly Endpoint[];
  routeCutOff: RouteCutOff;
};

type MakeAdminProvider = (applied: AppliedConfig) => RawPayloadComponentExport;

type PluginConfigBuilderDeps = ConfigTimeContext & { guardedEntry: GuardedEntry };

/** The only place that mutates the Payload `config`; modules and components merely describe contributions. */
export class PluginConfigBuilder implements BuiltInInternals {
  readonly managed: ManagedDocuments;
  readonly settings: TranslatorSettings;
  readonly access: TranslatorAccess;
  readonly taskRunnerFactory: TaskRunnerFactory;
  readonly runRecordStoreFactory: RunRecordStoreFactory;
  readonly provenance?: ProvenanceAccess;
  readonly schemaMap: CollectionSchemaMap;
  readonly translationProvider: TranslationProvider;
  readonly walk: LanguageTable;

  private readonly endpoints: Endpoint[] = [];
  private readonly dispatch: RouterDispatch;
  private readonly guardedEntry: GuardedEntry;
  private attached: readonly AttachedComponent[] = [];
  private readonly adminProviders: MakeAdminProvider[] = [];
  private readonly configModifiers: ConfigModifier[] = [];

  constructor(deps: PluginConfigBuilderDeps) {
    this.managed = deps.managed;
    this.settings = deps.settings;
    this.access = deps.access;
    this.taskRunnerFactory = deps.taskRunnerFactory;
    this.runRecordStoreFactory = deps.runRecordStoreFactory;
    this.provenance = deps.provenance;
    this.schemaMap = deps.schemaMap;
    this.translationProvider = deps.translationProvider;
    this.walk = deps.walk;
    this.guardedEntry = deps.guardedEntry;
    this.dispatch = new RouterDispatch(deps.settings.basePath, (modules) =>
      this.componentsNeedingText(modules)
    );
  }

  addGuardedEndpoint(endpoint: Endpoint, owner: OwnedRoute["owner"]): void {
    refuseAnOverlap(endpoint, this.endpoints);
    this.endpoints.push(endpoint);
    this.dispatch.own(endpoint, owner);
  }

  addComponents(
    components: readonly TranslationComponent[],
    rights: RightTable,
    listedModules: ReadonlySet<string>
  ): void {
    this.attached = attachComponents(components, { settings: this.settings, rights });
    refuseUnmetNeeds(this.attached, listedModules);
  }

  /** Register a global admin provider (e.g. the client cache provider). */
  addAdminProvider(make: MakeAdminProvider): void {
    this.adminProviders.push(make);
  }

  /** Register a config modifier (e.g. the runner's jobs/autorun/onInit setup). */
  addConfigModifier(modifier: ConfigModifier): void {
    this.configModifiers.push(modifier);
  }

  /** The one sink that writes every accumulated contribution into `config`. */
  applyTo(config: Config): Config {
    let result = config;
    for (const modify of this.configModifiers) result = modify(result);

    const registered = this.registerEndpoints(result);
    this.attachAdminProviders(result, registered);
    applyComponents(result, this.managed, this.attached, this.guardedEntry);
    return result;
  }

  private attachAdminProviders(config: Config, registered: readonly Endpoint[]): void {
    if (this.adminProviders.length === 0) return;
    if (!config.admin) config.admin = {};
    if (!config.admin.components) config.admin.components = {};
    if (!config.admin.components.providers) config.admin.components.providers = [];
    const applied: AppliedConfig = {
      config,
      endpoints: registered,
      routeCutOff: this.dispatch.routeCutOff,
    };
    config.admin.components.providers.push(...this.adminProviders.map((make) => make(applied)));
  }

  private componentsNeedingText(modules: readonly string[]): string {
    const named = componentsNeeding(this.attached, modules);
    return named.length === 0 ? "" : ` Components that need it: ${named.join("; ")}.`;
  }

  private registerEndpoints(config: Config): readonly Endpoint[] {
    if (this.endpoints.length === 0) return [];

    const host = [...(config.endpoints ??= [])];
    const notCovered = withoutRoutesTheHostOverrides(
      this.endpoints,
      host,
      this.settings.basePath,
      (route) => this.dispatch.componentsNeedingRouteText(route)
    );
    this.dispatch.refuseAClash(
      notCovered,
      (config.collections ?? []).map((collection) => collection.slug)
    );
    config.endpoints.push(...notCovered);
    this.dispatch.cutOffAtInit(config, notCovered, hostEndpointsAreCompared(host));
    return notCovered;
  }
}
