import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getDaftarEvent } from "@/lib/kuesioner/dev";

/** Kartu Panel pengembang: event publik (kuesioner tanpa login) → rekap. */
export async function DaftarEvent() {
  const event = await getDaftarEvent();
  return (
    <Card>
      <h2 className="text-lg font-semibold">Event publik</h2>
      <p className="mt-1 mb-4 text-sm text-muted">
        Kuesioner tanpa login (di luar data jamaah). Jawaban hanya bisa dibaca pengembang.
      </p>
      {event.length ? (
        <ul className="flex flex-col divide-y divide-border">
          {event.map((e) => (
            <li key={e.id}>
              <Link href={`/dev/event/${e.slug}`} className="flex items-center justify-between gap-3 py-3 hover:text-primary">
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{e.title}</span>
                  <span className="truncate font-mono text-xs text-muted">{e.slug}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge nada={e.is_open ? "sukses" : "netral"}>{e.is_open ? "Terbuka" : "Ditutup"}</Badge>
                  <ChevronRight className="size-4 text-muted" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Belum ada event.</p>
      )}
    </Card>
  );
}
