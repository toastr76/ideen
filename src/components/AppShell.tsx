"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { createLocalStore } from "@/lib/local-store";
import { logout } from "@/lib/push-client";
import { isFor, type Names, type Role } from "@/lib/tasks";
import type { Idea, Task } from "@/lib/types";
import { useTasks } from "@/hooks/useTasks";
import { useNow, useOnline, useToday } from "@/hooks/useEnv";
import PushToggle from "./PushToggle";
import SparkApp from "./SparkApp";
import TabSwitcher, { type Tab } from "./TabSwitcher";
import TasksView from "./TasksView";
import Toast, { type ToastData } from "./Toast";

const tabStore = createLocalStore<Tab>("spark:tab", "tasks");

interface Props {
  role: Role;
  names: Names;
  initialTasks: Task[];
  tasksError: string | null;
  /** Nur für den Owner geladen. */
  initialIdeas: Idea[];
  ideasError: string | null;
}

export default function AppShell({ role, names, initialTasks, tasksError, initialIdeas, ideasError }: Props) {
  const storedTab = useSyncExternalStore(tabStore.subscribe, tabStore.get, tabStore.getServer);
  // Partnerin sieht ausschließlich Aufgaben.
  const tab: Tab = role === "owner" && storedTab === "ideas" ? "ideas" : "tasks";

  const [toast, setToast] = useState<ToastData | null>(
    tasksError ? { id: 0, message: `Datenbank: ${tasksError}`, duration: 8000 } : null,
  );
  const showToast = useCallback((t: Omit<ToastData, "id">) => setToast({ ...t, id: Date.now() + Math.random() }), []);
  const dismissToast = useCallback(() => setToast(null), []);
  const showMessage = useCallback((message: string) => showToast({ message }), [showToast]);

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
  const pushToggle = <PushToggle onMessage={showMessage} />;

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
          headerActions={tab === "tasks" ? pushToggle : undefined}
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
            headerActions={tab === "ideas" ? pushToggle : undefined}
            active={tab === "ideas"}
          />
        </div>
      )}
    </>
  );
}
