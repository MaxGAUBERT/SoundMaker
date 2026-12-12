import React from 'react';


const CELL_HEIGHT = 20;

export const NoteBlock = ({
  note,
  cellWidth,
  selected,
  noteLabel,
  onMouseDown,
  onResizeLeft,
  onResizeRight
}) => {
  return (
    <div
      className="note absolute cursor-grab"
      data-selected={selected}
      style={{
        left: `${note.start * cellWidth}px`,
        top: `${note.row * CELL_HEIGHT}px`,
        width: `${note.length * cellWidth}px`,
        height: `${note.height * CELL_HEIGHT}px`
      }}
      onMouseDown={(e) => onMouseDown(e, note)}
    >
      {/* Resize zones */}
      <div
        className="absolute left-0 top-0 w-2 h-full cursor-ew-resize bg-black/15 hover:bg-black/30"
        onMouseDown={(e) => onResizeLeft(e, note)}
      />
      <div
        className="absolute right-0 top-0 w-2 h-full cursor-ew-resize bg-black/15 hover:bg-black/30"
        onMouseDown={(e) => onResizeRight(e, note)}
      />

      {/* Label */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center text-xs font-semibold">
        {noteLabel}
      </div>
    </div>
  );
};

function areEqual(prevProps, nextProps) {
  if (prevProps.cellWidth !== nextProps.cellWidth || prevProps.selected !== nextProps.selected) return false;
  if (prevProps.noteLabel !== nextProps.noteLabel) return false;

  // Compare les propriétés de note
  const prevNote = prevProps.note;
  const nextNote = nextProps.note;
  if (
    prevNote.start !== nextNote.start ||
    prevNote.row !== nextNote.row ||
    prevNote.length !== nextNote.length ||
    prevNote.height !== nextNote.height
  ) {
    return false;
  }

  // Compare les références des handlers (supposés stables)
  if (prevProps.onMouseDown !== nextProps.onMouseDown) return false;
  if (prevProps.onResizeLeft !== nextProps.onResizeLeft) return false;
  if (prevProps.onResizeRight !== nextProps.onResizeRight) return false;

  return true;
}

export default React.memo(NoteBlock, areEqual);
