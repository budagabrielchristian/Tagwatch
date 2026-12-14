import { LogOut, ShieldCheck, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Popover } from "radix-ui";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { initials, useLogout } from "@/api/auth";
import type { User } from "@tagwatch/shared";
import { spring } from "@/motion/tokens";

const item =
  "flex h-11 w-full items-center gap-2.5 rounded-lg px-3 text-body text-ink transition-colors duration-150 hover:bg-white/[0.06]";

/** Avatarul din antet: deschide profilul și ieșirea din cont. */
export function AccountMenu({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const logout = useLogout();
  const navigate = useNavigate();
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`Contul tău, ${user.name}`}
        className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(140deg,#2f5bf5,#1e8fd6)] text-meta font-medium text-white ring-1 ring-white/15 transition-[box-shadow,scale] duration-150 group-hover:ring-white/40 group-active:scale-95">
          {initials(user.name)}
        </span>
      </Popover.Trigger>
      <AnimatePresence>
        {open && (
          <Popover.Portal forceMount>
            <Popover.Content asChild align="end" sideOffset={8} forceMount>
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1, transition: spring.punchy }}
                exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }}
                className="z-50 w-64 origin-top-right rounded-xl border border-line bg-surface p-1.5 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.8)]"
              >
                <div className="px-3 pb-2.5 pt-2">
                  <p className="truncate text-body font-medium text-ink">{user.name}</p>
                  <p className="truncate text-sm text-ink-2">{user.email}</p>
                </div>
                <div className="my-1 h-px bg-line" />
                <Link to="/profil" className={item} onClick={() => setOpen(false)}>
                  <UserRound size={17} aria-hidden="true" className="text-ink-2" />
                  Profilul meu
                </Link>
                {user.isAdmin && (
                  <Link to="/admin" className={item} onClick={() => setOpen(false)}>
                    <ShieldCheck size={17} aria-hidden="true" className="text-ink-2" />
                    Admin: magazinele
                  </Link>
                )}
                <button
                  type="button"
                  className={item}
                  onClick={() => {
                    setOpen(false);
                    // Întâi plecăm de pe paginile contului, ca să nu ne trimită la conectare.
                    navigate("/");
                    logout.mutate(undefined, {
                      onSuccess: () => toast("Ai ieșit din cont."),
                      onError: (e) => toast.error(`Nu te-am putut scoate din cont: ${e.message}`),
                    });
                  }}
                >
                  <LogOut size={17} aria-hidden="true" className="text-ink-2" />
                  Ieși din cont
                </button>
              </motion.div>
            </Popover.Content>
          </Popover.Portal>
        )}
      </AnimatePresence>
    </Popover.Root>
  );
}
