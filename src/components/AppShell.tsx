"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api-client";
import { createLocalStore } from "@/lib/local-store";
import { logout } from "@/lib/push-client";
import { isFor, nameOf, otherRole, type Names, type Role } from "@/lib/tasks";
import type { Idea, Task } from "@/lib/types";
import { useTasks } from "@/hooks/useTasks";
import { useNow, useOnline, useToday } from "@/hooks/useEnv";
import { NameEditButton, NicknameWelcome, type SaveName } from "./NameSettings";
import PushToggle from "./PushToggle";
import SparkApp from "./SparkApp";
import TabSwitcher, { type Tab } from "./TabSwitcher";
import TasksView from "./TasksView";
import Toast, { type ToastData } from "./Toast";

const tabStore = createLocalStore<Tab>("spark:tab", "tasks");

interface Props {
  role: Role;
  names: Names;
  /** Partnerin hat noch keinen Namen für den Owner gewählt. */
  needsOwnerNickname?: boolean;
  initialTasks: Task[];
  tasksError: string | null;
  /** Nur für den Owner geladen. */
  initialIdeas: Idea[];
  ideasError: string | null;
}

export default function AppShell({
  role,
  names: initialNames,
  needsOwnerNickname = false,
  initialTasks,
  tasksError,
  initialIdeas,
  ideasError,
}: Props) {
  const storedTab = useSyncExternalStore(tabStore.subscribe, tabStore.get, tabStore.getServer);
  // Partnerin sieht ausschließlich Aufgaben.
  const tab: Tab = role === "owner" && storedTab === "ideas" ? "ideas" : "tasks";

  const [toast, setToast] = useState<ToastData | null>(
    tasksError ? { id: 0, message: `Datenbank: ${tasksError}`, duration: 8000 } : null,
  );
  const showToast = useCallback((t: Omit<ToastData, "id">) => setToast({ ...t, id: Date.now() + Math.random() }), []);
  const dismissToast = useCallback(() => setToast(null), []);
  const showMessage = useCallback((message: string) => showToast({ message }), [showToast]);

  const [names, setNames] = useState<Names>(initialNames);
  const [askNickname, setAskNickname] = useState(role === "partner" && needsOwnerNickname);
  // Default für „Standard behalten“: der Env-Name, solange noch nichts gespeichert ist.
  const [defaultOwnerName] = useState(initialNames.ownerName);
  const other = otherRole(role);

  const saveName: SaveName = useCallback(
    async (value) => {
      const field = role === "partner" ? "ownerName" : "partnerName";
      const next = await api<Names>("/api/settings/names", {
        method: "POST",
        body: JSON.stringify(value === null ? { useDefault: true } : { [field]: value }),
      });
      setNames({ ownerName: next.ownerName, partnerName: next.partnerName });
      setAskNickname(false);
    },
    [role],
  );

  const tasksApi = useTasks(initialTasks, role, {
    onError: showMessage,
    onUnauthorized: () => window.location.reload(),
  });

  const now = useNow();
  const today = useToday();
  const online = useOnline();

  const badge = useMemo(
    () => tasksApi.tasks.filter((t) => !t.is_done && isFor(t.assigned_to, role)).length,
    [tasksApi.tasks, role],
  );

  const switchTab = useCallback((t: Tab) => {
    tabStore.set(t);
    window.scrollTo({ top: 0 });
  }, []);

  const headerTop = role === "owner" ? <TabSwitcher tab={tab} onChange={switchTab} badge={badge} /> : undefined;
  const headerActions = (
    <>
      <NameEditButton otherName={nameOf(other, names)} onSave={saveName} />
      <PushToggle onMessage={showMessage} />
    </>
  );

  return (
    <>
      <div hidden={tab !== "tasks"}>
        <TasksView
          role={role}
          names={names}
          tasks={tasksApi.tasks}
          realtime={tasksApi.realtime}
          create={tasksApi.create}
          update={tasksApi.update}
          remove={tasksApi.remove}
          removeNow={tasksApi.removeNow}
          undoRemove={tasksApi.undoRemove}
          online={online}
          today={today}
          now={now}
          active={tab === "tasks"}
          headerTop={headerTop}
          headerActions={tab === "tasks" ? headerActions : undefined}
          showToast={showToast}
          onLogout={() => void logout()}
        />
        {tab === "tasks" && <Toast toast={toast} onDismiss={dismissToast} />}
      </div>

      {role === "owner" && (
        // Bleibt gemountet → Ideen-Zustand & Live-Sync überleben den Tab-Wechsel.
        <div hidden={tab !== "ideas"}>
          <SparkApp
            initialIdeas={initialIdeas}
            initialError={ideasError}
            headerTop={headerTop}
            headerActions={tab === "ideas" ? headerActions : undefined}
            active={tab === "ideas"}
          />
        </div>
      )}

      {askNickname && (
        <NicknameWelcome partnerName={names.partnerName} defaultOwnerName={defaultOwnerName} onSave={saveName} />
      )}
    </>
  );
}
