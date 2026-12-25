import MotorGlyph from "@/components/adaptive/MotorGlyph";
import MunkMark from "@/components/brand/MunkMark";
import { motorDisplayBody, type StreamMessage } from "@/lib/data/message-streams";
import type { DualStreamCopy } from "./DualStreamMessages";
import { Mic } from "lucide-react";
import { ICON } from "@/components/ui/icon";

export default function DualStreamBubble({
  message,
  copy,
}: {
  message: StreamMessage;
  copy: DualStreamCopy;
}) {
  const motor = message.stream === "motor";
  const body = motor ? motorDisplayBody(message.body) : message.body;
  return (
    <li
      data-stream-bubble={message.stream}
      data-propose={message.propose ? "true" : undefined}
      className="flex flex-col items-start gap-1"
    >
      {motor ? (
        <span className="inline-flex items-center gap-1.5 text-micro text-fg-faint">
          <MotorGlyph className="size-3" />
          {message.propose ? copy.propose : copy.motorTitle}
        </span>
      ) : message.senderIsCoach ? (
        <MunkMark name={message.senderHandle ?? "Munk"} />
      ) : (
        <span className="text-micro text-fg-faint">
          @{message.senderHandle}
        </span>
      )}

      <div className="max-w-full rounded-tile border hairline px-4 py-3 bg-(--inset)">
        {message.kind === "audio" ? (
          <div data-munk-voice="" className="flex items-center gap-2 text-copy">
            <Mic {...ICON} className="size-4" />
            <span>{copy.voice}</span>
            {message.mediaDurationSec ? (
              <span className="numeric text-fg-faint text-micro">
                {message.mediaDurationSec}s
              </span>
            ) : null}
          </div>
        ) : null}
        {body ? (
          <p className="text-copy whitespace-pre-wrap break-words">
            {body}
          </p>
        ) : null}
      </div>
    </li>
  );
}
