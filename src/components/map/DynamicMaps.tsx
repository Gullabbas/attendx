"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/primitives";

export const DynamicGeofenceMap = dynamic(
  () => import("./LeafletGeofenceMap").then((m) => m.LeafletGeofenceMap),
  {
    ssr: false,
    loading: () => <Skeleton className="h-64 w-full rounded-2xl sm:h-72" />,
  }
);

export const DynamicOfficePicker = dynamic(
  () => import("./LeafletOfficePicker").then((m) => m.LeafletOfficePicker),
  {
    ssr: false,
    loading: () => <Skeleton className="h-64 w-full rounded-2xl" />,
  }
);

export const DynamicLiveMap = dynamic(
  () => import("./LeafletLiveMap").then((m) => m.LeafletLiveMap),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[460px] w-full rounded-2xl" />,
  }
);
