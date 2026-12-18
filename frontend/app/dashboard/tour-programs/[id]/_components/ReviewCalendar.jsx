"use client";

import { useRef, useState } from "react";
import TourCalendar from "@/components/tour/TourCalendar";
import CommentPopover, { popoverPlace } from "@/components/tour/CommentPopover";
import { commentCount } from "@/components/tour/tourModel";
import { firstName } from "@/lib/tourPrograms";

function legendNote(program) {
  const n = commentCount(program);
  if (!n) return null;
  return n === 1 ? "1 comment added" : `${n} comments added`;
}

// The plan read only. While it waits for my review, clicking a day opens a small popover to
// comment on it. highlight: dates "Show day" points at. review: useTourReview().
export default function ReviewCalendar({ program, review, highlight }) {
  const bodyRef = useRef(null);
  const [pop, setPop] = useState(null);
  const canComment = program.status === "SUBMITTED" && program.canReview;
  const who = firstName(program.user.name);
  const open = (date, anchor) => setPop({
    date, anchor, place: popoverPlace(anchor, bodyRef.current),
  });
  const day = pop && program.days.find((d) => d.date === pop.date);
  return (
    <TourCalendar
      program={program}
      sub={canComment ? `Read only · click a day to leave a comment for ${who}` : "Read only"}
      legendNote={legendNote(program)}
      modeOf={(d) => (canComment && !d.weekOff ? "comment" : null)}
      onOpen={canComment ? open : null}
      selected={pop?.date}
      highlight={highlight}
      bodyRef={bodyRef}
    >
      {day && (
        <CommentPopover
          key={day.date}
          day={day}
          who={who}
          place={pop.place}
          anchor={pop.anchor}
          busy={review.busy}
          onAdd={(body) => review.addComment(day.date, body)}
          onDelete={review.deleteComment}
          onClose={() => setPop(null)}
        />
      )}
    </TourCalendar>
  );
}
