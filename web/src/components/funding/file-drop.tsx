"use client";

import { Camera, ImageUp, RefreshCw } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/format";

export interface PickedFile {
  file: File;
  url: string;
}

export function FileDrop({
  id,
  label,
  hint,
  value,
  onChange,
  pickLabel,
  replaceLabel,
  icon,
}: {
  id: string;
  label: ReactNode;
  hint: ReactNode;
  value: PickedFile | null;
  onChange: (value: PickedFile | null) => void;
  pickLabel: string;
  replaceLabel: string;
  icon?: ReactNode;
}) {
  const [dragging, setDragging] = useState(false);
  const latest = useRef<PickedFile | null>(value);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  // Release the preview URL when the picker unmounts.
  useEffect(() => () => {
    if (latest.current) URL.revokeObjectURL(latest.current.url);
  }, []);

  function pick(file: File | undefined) {
    if (!file) return;
    if (value) URL.revokeObjectURL(value.url);
    onChange({ file, url: URL.createObjectURL(file) });
  }

  return (
    <div>
      <p className="mb-2 flex items-center gap-2 font-semibold text-ink">
        {icon}
        {label}
      </p>
      <label
        htmlFor={id}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          pick(event.dataTransfer.files[0]);
        }}
        className={cn(
          "group rounded-sheet relative flex min-h-44 cursor-pointer flex-col items-center justify-center overflow-hidden border-2 border-dashed p-5 text-center transition-colors",
          dragging ? "border-stamp bg-stamp/8" : value ? "border-transparent bg-paper" : "border-line-strong bg-surface hover:border-stamp hover:bg-stamp/8",
        )}
      >
        {value ? (
          <>
            <Image src={value.url} alt="" fill unoptimized className="object-cover" />
            {/* Labels sit on solid pills, so they read over any photo. */}
            <span className="relative mt-auto inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1.5 text-xs font-semibold text-ink ring-1 ring-line">
              <RefreshCw className="size-3.5" aria-hidden /> {replaceLabel}
            </span>
            <span className="relative mt-2 max-w-full truncate rounded-full bg-surface/90 px-2.5 py-0.5 text-xs text-ink">{value.file.name}</span>
          </>
        ) : (
          <>
            <span className="rounded-sheet grid size-12 place-items-center bg-stamp/8 text-stamp transition-transform group-hover:scale-105">
              <Camera className="size-5" aria-hidden />
            </span>
            <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-stamp">
              <ImageUp className="size-4" aria-hidden /> {pickLabel}
            </span>
            <span className="mt-1 text-xs text-subtle">{hint}</span>
          </>
        )}
        <input
          id={id}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
    </div>
  );
}
