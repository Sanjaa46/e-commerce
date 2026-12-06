"use client";

import { ChatCircleText } from "@phosphor-icons/react";
import { openVoicollo } from "./bridge";

/** «Чатаар асуух» and friends: opens the Voicollo widget (docs/03 §1.3). */
export function ChatButton({
  label,
  className = "btn btn-line",
  icon = true,
}: {
  label: string;
  className?: string;
  icon?: boolean;
}) {
  return (
    <button type="button" className={className} onClick={() => openVoicollo()} data-voicollo-open="">
      {icon ? <ChatCircleText size={20} weight="light" aria-hidden="true" /> : null}
      {label}
    </button>
  );
}
