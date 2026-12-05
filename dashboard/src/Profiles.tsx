import { BrandLogo } from "./BrandAssets";
import React, { useState, useMemo } from "react";
import {
  Plus,
  Palette,
  Video,
  ArrowLeft,
  Archive,
  RotateCcw,
  Pencil,
  Check,
  Layers3,
  AlertCircle,
} from "lucide-react";
import {
  api,
  type BrandProfile,
  type YoutubeChannel,
  type Settings as SettingsType,
} from "./api";
import { Button, Field, Modal, Empty } from "./ui";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "./components/ui/card";
import { Badge } from "./components/ui/badge";
import { Input } from "./components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "./components/ui/select";
import { Settings } from "./Settings";
import { defaultConfig } from "../../src/domain/config";

export function SelectionFields({
  value,
  onChange,
  brands,
  channels,
  workspaceConfig,
}: {
  workspaceConfig?: SettingsType["config"];
  value: SettingsType;
  onChange: (s: SettingsType) => void;
  brands: BrandProfile[];
  channels: YoutubeChannel[];
}) {
  const brand = brands.find((b) => b.id === value.brandId),
    channel = channels.find((c) => c.id === value.youtubeChannelId);
  return (
    <div className="selection-panel space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-600">
        <Layers3 size={14} className="text-blue-600" />
        Brand & destination
      </div>
      <div className="form-grid">
        <div className="field">
          <span id="brand-select-label">Video brand</span>
          <Select
            value={value.brandId ?? "default"}
            onValueChange={(id) => {
              const b = brands.find((b) => b.id === id);
              onChange({
                ...value,
                brandId: b?.id,
                selection: undefined,
                config: b?.config ?? workspaceConfig ?? defaultConfig,
                generation: {
                  ...value.generation,
                  channel:
                    b?.config.brand.channelName ??
                    workspaceConfig?.brand.channelName ??
                    value.generation.channel,
                },
              });
            }}
          >
            <SelectTrigger
              aria-labelledby="brand-select-label"
              className="w-full bg-white h-9.5"
            >
              <SelectValue placeholder="Choose brand" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Workspace defaults</SelectItem>
              {brands
                .filter((b) => !b.archived || b.id === value.brandId)
                .map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                    {b.archived ? " (archived)" : ""}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="field">
          <span id="channel-select-label">Target YouTube channel</span>
          <Select
            value={value.youtubeChannelId ?? "none"}
            onValueChange={(id) =>
              onChange({
                ...value,
                youtubeChannelId: id === "none" ? undefined : id,
                selection: undefined,
              })
            }
          >
            <SelectTrigger
              aria-labelledby="channel-select-label"
              className="w-full bg-white h-9.5"
            >
              <SelectValue placeholder="Choose channel" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Decide later</SelectItem>
              {channels
                .filter((c) => !c.archived || c.id === value.youtubeChannelId)
                .map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                    {c.archived ? " (archived)" : ""}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <p className="text-xs text-zinc-500">
        {brand ? `${brand.name} visual settings` : "Workspace visual settings"}{" "}
        · {channel ? channel.identifier : "No destination selected"}. Channel
        selection sets the destination. Connect it in Accounts & media;
        publishing requires separate approval.
      </p>
    </div>
  );
}

export default function Profiles({
  brands,
  channels,
  settings,
  refresh,
  notify,
}: {
  brands: BrandProfile[];
  channels: YoutubeChannel[];
  settings: SettingsType;
  refresh: () => Promise<void>;
  notify: (s: string) => void;
}) {
  const [tab, setTab] = useState("brands"),
    [archived, setArchived] = useState(false),
    [modal, setModal] = useState<"brand" | "channel" | null>(null),
    [editing, setEditing] = useState<BrandProfile | null>(null),
    [savedName, setSavedName] = useState(""),
    [editChannel, setEditChannel] = useState<YoutubeChannel | null>(null),
    [name, setName] = useState(""),
    [identifier, setIdentifier] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [brandTab, setBrandTab] = useState("brand");

  async function change(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await refresh();
      notify("Profile updated. Existing videos keep their original settings.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const editingSettings = useMemo(
    () => ({
      ...settings,
      config: editing?.config ?? settings.config,
      generation: {
        ...settings.generation,
        channel:
          editing?.config.brand.channelName ?? settings.generation.channel,
      },
    }),
    [settings, editing?.config],
  );

  if (editing)
    return (
      <>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button secondary size="sm" onClick={() => setEditing(null)}>
              <ArrowLeft size={14} />
              All brands
            </Button>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">Brand profile</Badge>
              <Input
                aria-label="Profile name"
                value={editing.name}
                maxLength={80}
                className="h-8 w-56 bg-white font-medium"
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
              />
            </div>
          </div>
          <Tabs value={brandTab} onValueChange={setBrandTab}>
            <TabsList>
              <TabsTrigger value="brand">Identity & palette</TabsTrigger>
              <TabsTrigger value="templates">Scene templates</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <Settings
          key={editing.id + brandTab}
          value={editingSettings}
          tab={brandTab}
          heading={{
            eyebrow: "BRAND PROFILE",
            title: editing.name || "Untitled brand",
            description:
              "Customize this brand's visual identity, palette, captions, and default scene layouts.",
          }}
          onDiscard={() =>
            setEditing((cur) => (cur ? { ...cur, name: savedName } : cur))
          }
          persist={async (value) => {
            const result = await api<BrandProfile>(
              `/brands/${editing.id}`,
              "PUT",
              {
                name: editing.name,
                config: value.config,
                archived: editing.archived,
              },
            );
            setEditing(result);
            setSavedName(result.name);
            await refresh();
            return value;
          }}
          onSave={() => {}}
          notify={notify}
        />
      </>
    );

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">BRANDS & DESTINATIONS</p>
          <h1>Brands & channels</h1>
          <p>
            Manage reusable channel visual identities and target YouTube
            destinations.
          </p>
        </div>
        <Button
          onClick={() => {
            setName("");
            setIdentifier("");
            setEditChannel(null);
            setError("");
            setModal(tab === "brands" ? "brand" : "channel");
          }}
        >
          <Plus size={16} />
          {tab === "brands" ? "New brand" : "Add channel"}
        </Button>
      </div>
      <div className="profile-stats">
        <span className="profile-stat">
          <strong>{brands.filter((b) => !b.archived).length}</strong>Active
          brands
        </span>
        <span className="profile-stat">
          <strong>{channels.filter((c) => !c.archived).length}</strong>Saved
          destinations
        </span>
        <span className="profile-stat">
          Destinations save intent only · OAuth publishing is disabled
        </span>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
          <TabsList>
            <TabsTrigger value="brands">
              <Palette size={14} />
              Brands
            </TabsTrigger>
            <TabsTrigger value="channels">
              <Video size={14} />
              YouTube channels
            </TabsTrigger>
          </TabsList>
          <Button secondary size="sm" onClick={() => setArchived(!archived)}>
            {archived ? "Show active" : "Show archived"}
          </Button>
        </div>
        {error && !modal && (
          <div role="alert" className="error-banner mb-5">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <TabsContent value="brands">
          <div className="profile-grid">
            {brands
              .filter((b) => b.archived === archived)
              .map((b) => (
                <Card key={b.id} className="profile-card gap-0 py-0">
                  <div
                    className="profile-cover"
                    style={{
                      backgroundColor: b.config.theme.background,
                      color: b.config.theme.accent,
                    }}
                  >
                    <div className="profile-monogram">
                      <BrandLogo
                        path={b.config.brand.logo}
                        fallback={b.config.brand.logoText}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] tracking-[0.16em] uppercase opacity-75">
                        Channel identity
                      </p>
                      <p className="font-semibold text-sm mt-0.5 truncate">
                        {b.config.brand.channelName ?? b.name}
                      </p>
                    </div>
                  </div>
                  <CardHeader className="pt-5 pb-3">
                    <CardTitle className="text-base">{b.name}</CardTitle>
                    <CardDescription className="text-xs">
                      Custom palette, captions, and template variants
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="py-3 flex items-center gap-2">
                    {[
                      b.config.theme.accent,
                      b.config.theme.background,
                      b.config.theme.text,
                    ].map((color, i) => (
                      <span
                        key={i}
                        title={color}
                        className="size-5 rounded-full border border-zinc-200"
                        style={{ background: color }}
                      />
                    ))}
                    <Badge
                      variant={b.archived ? "outline" : "secondary"}
                      className="ml-auto"
                    >
                      {b.archived ? "Archived" : "Active"}
                    </Badge>
                  </CardContent>
                  <CardFooter className="pt-2 pb-5 gap-2">
                    <Button
                      secondary
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setEditing(b);
                        setSavedName(b.name);
                        setBrandTab("brand");
                      }}
                    >
                      <Pencil size={13} />
                      Customize
                    </Button>
                    <Button
                      secondary
                      size="sm"
                      disabled={busy}
                      title={b.archived ? "Restore brand" : "Archive brand"}
                      aria-label={`${b.archived ? "Restore" : "Archive"} ${b.name}`}
                      onClick={() =>
                        change(() =>
                          api(`/brands/${b.id}`, "PUT", {
                            name: b.name,
                            config: b.config,
                            archived: !b.archived,
                          }),
                        )
                      }
                    >
                      {b.archived ? (
                        <RotateCcw size={14} />
                      ) : (
                        <Archive size={14} />
                      )}
                    </Button>
                  </CardFooter>
                </Card>
              ))}
          </div>
          {!brands.some((b) => b.archived === archived) && (
            <div className="panel">
              <Empty
                title={
                  archived ? "No archived brands" : "Create your first brand"
                }
                description="Save a reusable visual identity with colors, logo, captions, and template defaults."
              >
                {!archived && (
                  <Button
                    onClick={() => {
                      setName(settings.config?.brand.channelName ?? "");
                      setModal("brand");
                    }}
                  >
                    Create brand from workspace
                  </Button>
                )}
              </Empty>
            </div>
          )}
        </TabsContent>
        <TabsContent value="channels">
          <div className="profile-grid">
            {channels
              .filter((c) => c.archived === archived)
              .map((c) => (
                <Card key={c.id} className="profile-card">
                  <CardHeader>
                    <div className="flex justify-between items-start mb-2">
                      <div className="rounded-xl bg-red-50 p-2.5 text-red-600">
                        <Video size={20} />
                      </div>
                      <Badge variant="outline" className="text-zinc-500">
                        Not connected
                      </Badge>
                    </div>
                    <CardTitle className="text-base">{c.name}</CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {c.identifier}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="text-xs text-zinc-500 leading-relaxed">
                    Select this destination for videos and automations. Connect
                    through Accounts & media before approving a YouTube upload.
                  </CardContent>
                  <CardFooter className="gap-2">
                    <Button
                      secondary
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setEditChannel(c);
                        setName(c.name);
                        setIdentifier(c.identifier);
                        setError("");
                        setModal("channel");
                      }}
                    >
                      <Pencil size={13} />
                      Edit
                    </Button>
                    <Button
                      secondary
                      size="sm"
                      disabled={busy}
                      title={c.archived ? "Restore channel" : "Archive channel"}
                      aria-label={`${c.archived ? "Restore" : "Archive"} ${c.name}`}
                      onClick={() =>
                        change(() =>
                          api(`/channels/${c.id}`, "PUT", {
                            name: c.name,
                            identifier: c.identifier,
                            archived: !c.archived,
                          }),
                        )
                      }
                    >
                      {c.archived ? (
                        <RotateCcw size={14} />
                      ) : (
                        <Archive size={14} />
                      )}
                    </Button>
                  </CardFooter>
                </Card>
              ))}
          </div>
          {!channels.some((c) => c.archived === archived) && (
            <div className="panel">
              <Empty
                title={
                  archived
                    ? "No archived channels"
                    : "No YouTube destinations saved"
                }
                description="Add a @handle or UC-prefixed channel ID to tag jobs and automations."
              >
                {!archived && (
                  <Button
                    onClick={() => {
                      setName("");
                      setIdentifier("");
                      setEditChannel(null);
                      setModal("channel");
                    }}
                  >
                    Add YouTube channel
                  </Button>
                )}
              </Empty>
            </div>
          )}
        </TabsContent>
      </Tabs>
      {modal && (
        <Modal
          title={
            modal === "brand"
              ? "Create a brand"
              : editChannel
                ? "Edit channel"
                : "Add YouTube channel"
          }
          subtitle={
            modal === "brand"
              ? "Initialize from your current workspace defaults, then customize."
              : "Save a target destination. This does not connect or publish to YouTube."
          }
          close={() => setModal(null)}
        >
          <form
            className="p-6 space-y-5"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                if (modal === "brand") {
                  const config = structuredClone(
                    settings.config ?? defaultConfig,
                  );
                  config.brand.channelName = name.slice(0, 48);
                  config.brand.logoText = name
                    .split(/\s+/)
                    .map((s) => s[0])
                    .join("")
                    .slice(0, 4)
                    .toUpperCase();
                  const b = await api<BrandProfile>("/brands", "POST", {
                    name,
                    config,
                  });
                  setEditing(b);
                  setSavedName(b.name);
                } else
                  await api(
                    editChannel ? `/channels/${editChannel.id}` : "/channels",
                    editChannel ? "PUT" : "POST",
                    {
                      name,
                      identifier,
                      archived: editChannel?.archived ?? false,
                    },
                  );
                await refresh();
                setModal(null);
                notify("Profile saved.");
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label={modal === "brand" ? "Brand name" : "Channel name"}>
              <Input
                required
                className="bg-white"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  modal === "brand"
                    ? "Learn Code With Durgesh"
                    : "My YouTube channel"
                }
              />
            </Field>
            {modal === "channel" && (
              <Field
                label="YouTube handle or channel ID"
                hint="Example: @YourChannel or a UC-prefixed channel ID. Ownership is not verified."
              >
                <Input
                  required
                  className="bg-white"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="@YourChannel"
                />
              </Field>
            )}
            {error && (
              <div role="alert" className="error-banner">
                <AlertCircle size={16} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4">
              <Button type="button" secondary onClick={() => setModal(null)}>
                Cancel
              </Button>
              <Button busy={busy}>
                <Check size={15} />
                Save {modal}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
