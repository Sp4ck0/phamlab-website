import { useRef, type TextareaHTMLAttributes } from 'react';
import { useAutoGrow } from '../../hooks/useAutoGrow';

/** "The longer version" box: grows to fit the note, so a long one shows
 *  without dragging the corner. Its starting and largest heights are in
 *  drawer.css (.note-box). */
export function NoteBox(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useAutoGrow(ref, props.value, { borders: true, beforePaint: true });

  return <textarea {...props} ref={ref} className="note-box" />;
}
