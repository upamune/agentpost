import { useState, type ReactNode } from "react";
import { CommandList } from "./command-list";
import { KeyHint } from "./shortcut-hint";
import type { Actions } from "@/mail/shortcuts";
import type { Folder } from "@/mail/model";
import { Command, Keyboard, Settings, Star } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { useMutation } from "@tanstack/react-query";
import { localPart } from "@/mail/format";
import { mailApi } from "@/mail/api";
import type { Store, Session } from "@/mail/use-mailbox";

export type Panel =
  | "account"
  | "add"
  | "filter"
  | "settings"
  | "shortcuts"
  | "commands"
  | "more"
  | { title: string; message: string; secret?: string; inbox?: string };
interface Preferences {
  size: number;
  compact: boolean;
}
interface Props {
  panel: Panel;
  show: (panel?: Panel) => void;
  store: Store;
  preferences: Preferences;
  save: (value: Preferences) => void;
  connect: (session: Session) => void;
  query: string;
  address?: string;
  filter: (query: string, address?: string) => void;
  actions: Actions;
  go: (folder: Folder) => void;
  star?: () => void;
  starred: boolean;
  created: (id: string) => void;
}
type Fields = Record<string, string>;

function Submit({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action: (fields: Fields) => void | Promise<void>;
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      aria-busy={pending}
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        const fields: Fields = {};
        new FormData(event.currentTarget).forEach((value, key) => {
          if (typeof value === "string") fields[key] = value.trim();
        });
        setPending(true);
        try {
          await action(fields);
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Could not complete request.");
        } finally {
          setPending(false);
        }
      }}
    >
      {children}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? "Working…" : title}
      </Button>
    </form>
  );
}
const titles = {
  account: "Connect to agentpost",
  settings: "Settings",
  shortcuts: "Keyboard shortcuts",
  commands: "Command menu",
  add: "Create address",
  filter: "Search filters",
  more: "More actions",
};
export function Panels(props: Props) {
  const { panel, show, store } = props;
  const isList = panel === "commands" || panel === "shortcuts";
  const connection = useMutation({
    mutationFn: async ({ token, inbox }: Fields) => {
      const api = mailApi({ token, inbox });
      const initial = await api.addresses();
      props.connect({ api, initial });
    },
    gcTime: 0,
    retry: false,
  });
  const title =
    typeof panel === "object"
      ? panel.title
      : panel === "account" && store.api
        ? "Connected to agentpost"
        : titles[panel];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !store.create.isPending && !connection.isPending) show();
      }}
    >
      <DialogContent
        className={
          isList
            ? "command-panel rounded-2xl p-5"
            : "panel max-h-[94dvh] overflow-auto rounded-2xl p-5 sm:max-w-[430px]"
        }
        initialFocus={
          isList ? () => document.querySelector<HTMLInputElement>("[data-command-search]") : false
        }
      >
        <DialogTitle className="pr-8">{title}</DialogTitle>
        <PanelBody {...props} login={connection.mutateAsync} />
      </DialogContent>
    </Dialog>
  );
}
function PanelBody({
  panel,
  show,
  store,
  login,
  preferences,
  save,
  address,
  query,
  filter,
  created,
  star,
  starred,
  actions,
  go,
}: Props & { login: (fields: Fields) => Promise<void> }) {
  switch (panel) {
    case "account":
      if (store.api)
        return (
          <>
            <p>{location.host}</p>
            <p>
              Disconnecting clears this tab’s mail and drafts. Your Cloudflare Access session stays
              active.
            </p>
            <Button onClick={() => location.replace(location.pathname)}>Disconnect</Button>
          </>
        );
      return (
        <Submit title="Connect" action={login}>
          <p>
            Replace demo mail with mail from {location.host}. Credentials stay in memory until
            reload.
          </p>
          <label>
            Bearer token
            <Input
              name="token"
              autoComplete="off"
              type="password"
              placeholder="Leave blank for Cloudflare Access"
              pattern="[A-Za-z0-9_\-]{32,256}"
            />
          </label>
          <label>
            Inbox ID
            <Input
              name="inbox"
              autoComplete="off"
              placeholder="Required for an inbox token"
              pattern="[A-Fa-f0-9\-]{36}"
            />
          </label>
        </Submit>
      );
    case "add":
      return (
        <Submit
          title="Create address"
          action={async ({ local }) => {
            if (local && !/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*$/i.test(local))
              throw new Error("Enter a valid mailbox name without the domain.");
            const box = await store.create.mutateAsync(local.toLowerCase());
            created(box.id);
            show(
              box.token
                ? {
                    title: "Save your inbox token",
                    message: "Save the inbox ID and token together. The token is only shown once.",
                    inbox: box.id,
                    secret: box.token,
                  }
                : undefined,
            );
            store.create.reset();
          }}
        >
          <p>
            {store.api
              ? "Creates an inbox on your configured domain."
              : "This demo address stays in the current tab."}
          </p>
          <label>
            Address name
            <Input
              name="local"
              maxLength={64}
              placeholder="Leave blank for a random name"
              autoComplete="off"
            />
          </label>
        </Submit>
      );
    case "settings":
      return (
        <Submit
          title="Save settings"
          action={({ size, density }) =>
            save({ size: Number(size), compact: density === "Compact" })
          }
        >
          <label>
            Messages per page
            <select name="size" defaultValue={preferences.size}>
              {[10, 25, 50].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Display density
            <select name="density" defaultValue={preferences.compact ? "Compact" : "Default"}>
              <option>Default</option>
              <option>Compact</option>
            </select>
          </label>
          <p>
            Read status, stars, drafts, archive and trash are kept only in this tab. Reloading
            clears them.
          </p>
        </Submit>
      );
    case "filter":
      return (
        <Submit title="Apply filters" action={({ term, box }) => filter(term, box || undefined)}>
          <label>
            Search loaded mail
            <Input name="term" defaultValue={query} />
          </label>
          <fieldset className="min-w-0">
            <legend className="text-[13px] font-medium">Address</legend>
            <div className="max-h-[42dvh] overflow-auto overscroll-contain">
              {[{ id: "", address: "All addresses" }, ...store.boxes].map((item) => (
                <label className="choice" key={item.id} title={item.address}>
                  <input
                    type="radio"
                    name="box"
                    value={item.id}
                    defaultChecked={(address ?? "") === item.id}
                    className="size-4 shrink-0 accent-primary"
                  />
                  <bdi>{localPart(item.address)}</bdi>
                </label>
              ))}
            </div>
          </fieldset>
        </Submit>
      );
    case "more":
      return (
        <>
          {star && (
            <Button variant="ghost" onClick={star}>
              <Star />
              {starred ? "Remove stars" : "Add stars"}
              <KeyHint id="star" />
            </Button>
          )}
          <Button variant="ghost" onClick={() => show("commands")}>
            <Command />
            Command menu
            <KeyHint id="commands" />
          </Button>
          <Button variant="ghost" onClick={() => show("settings")}>
            <Settings />
            Settings
            <KeyHint id="settings" />
          </Button>
          <Button variant="ghost" onClick={() => show("shortcuts")}>
            <Keyboard />
            Keyboard shortcuts
            <KeyHint id="shortcuts" />
          </Button>
        </>
      );
    case "shortcuts":
    case "commands":
      return (
        <CommandList help={panel === "shortcuts"} actions={actions} go={go} close={() => show()} />
      );
    default:
      return (
        <>
          <p className="wrap-anywhere">{panel.message}</p>
          {panel.inbox && (
            <label>
              Inbox ID
              <Input readOnly value={panel.inbox} onFocus={(e) => e.target.select()} />
            </label>
          )}
          {panel.secret && (
            <label>
              Inbox token
              <Input readOnly value={panel.secret} onFocus={(e) => e.target.select()} />
            </label>
          )}
        </>
      );
  }
}
