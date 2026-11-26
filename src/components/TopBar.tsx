interface TopBarProps {
  inRoom: boolean;
  onOpenCatalog?: () => void;
  onOpenHowTo?: () => void;
  onCreateRoom: () => void;
  onLeaveRoom: () => void;
}

export function TopBar({
  inRoom,
  onOpenCatalog,
  onOpenHowTo,
  onCreateRoom,
  onLeaveRoom,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FFFDF7]/90 backdrop-blur-md border-b-2 border-[#E6D9C3]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => {
            if (inRoom) onLeaveRoom();
          }}
          className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#332924] whitespace-nowrap shrink-0 cursor-pointer"
        >
          BashBox
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#6B5B50]">
          {!inRoom ? (
            <>
              <button
                type="button"
                onClick={onOpenCatalog}
                className="hover:text-[#332924] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Minijuegos
              </button>
              <button
                type="button"
                onClick={onOpenHowTo}
                className="hover:text-[#332924] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cómo Jugar
              </button>
            </>
          ) : (
            <span className="text-[#6B5B50] whitespace-nowrap shrink-0">
              Sala Multijugador Activa
            </span>
          )}
        </nav>

        <div className="flex items-center shrink-0">
          {inRoom ? (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="min-h-[38px] px-4 py-1.5 text-sm font-bold text-[#7F1D1D] bg-[#FECACA] hover:bg-[#FCA5A5] border-2 border-[#F87171] border-b-4 active:translate-y-0.5 active:border-b-2 rounded-2xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Salir de Sala
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateRoom}
              className="min-h-[38px] px-4 py-1.5 text-sm font-bold text-[#064E3B] bg-[#A7F3D0] hover:bg-[#6EE7B7] border-2 border-[#34D399] border-b-4 active:translate-y-0.5 active:border-b-2 rounded-2xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Crear Sala
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
