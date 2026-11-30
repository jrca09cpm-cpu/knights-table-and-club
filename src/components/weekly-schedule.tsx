import { useDashboard } from "@/hooks/use-dashboard";
import { useStudioActions } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { weekDays } from "@/data/catalog";

import { Button } from "./ui/button";
export function WeeklySchedule() {
  const { data } = useDashboard();
  const { saveWeeklyHours } = useStudioActions(data);
  const qc = useQueryClient();
  const [barber, setBarber] = useState(data.barbers[0]?.id ?? "");
  return (
    <div className="grid gap-4 mt-6">
      <h3 className="text-lg font-bold">Horario semanal por Knight</h3>
      <label className="form-label">
        Knight
        <select className="form-field" value={barber} onChange={(e) => setBarber(e.target.value)}>
          {data.barbers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      {weekDays.map((day) => {
        const h = data.weeklyHours.find((h) => h.barberId === barber && h.day === day.id);
        return (
          <form
            key={barber + day.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-border pb-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await saveWeeklyHours({
                  barberId: barber,
                  day: day.id,
                  open: Number(f.get("open")),
                  close: Number(f.get("close")),
                  enabled: f.get("enabled") === "on",
                });
                await qc.invalidateQueries({ queryKey: ["dashboard"] });
                toast.success("Horario actualizado");
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "No se pudo guardar");
              }
            }}
          >
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" name="enabled" defaultChecked={h?.enabled ?? true} />
              {day.label}
            </label>
            <div className="flex gap-2 items-center">
              <input
                type="number"
                min="0"
                max="23"
                className="form-field !w-14 !p-2"
                name="open"
                defaultValue={h?.open ?? 10}
                aria-label={`Apertura ${day.label}`}
              />
              <span className="text-muted-foreground text-xs">a</span>
              <input
                type="number"
                min="1"
                max="24"
                className="form-field !w-14 !p-2"
                name="close"
                defaultValue={h?.close ?? 20}
                aria-label={`Cierre ${day.label}`}
              />
            </div>
            <Button
              variant="goldOutline"
              size="sm"
              type="submit"
              className="col-span-2 sm:col-span-1"
            >
              Guardar
            </Button>
          </form>
        );
      })}
    </div>
  );
}
