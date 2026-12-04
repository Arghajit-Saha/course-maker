export {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookmarkIcon as BookMarkIcon,
  CheckIcon,
  ClockIcon,
  XIcon as CloseIcon,
  DownloadIcon,
  ExternalLinkIcon as ExternalIcon,
  FastForwardIcon as ForwardIcon,
  Grid2x2Icon as GridViewIcon,
  ListIcon as ListViewIcon,
  MaximizeIcon as FullscreenIcon,
  MinimizeIcon as ExitFullscreenIcon,
  PanelRightIcon as SidebarIcon,
  PauseIcon,
  PencilIcon as EditIcon,
  PlayIcon,
  RefreshCwIcon as SyncIcon,
  RepeatIcon as LoopIcon,
  RewindIcon,
  SearchIcon,
  Trash2Icon as TrashIcon,
  Volume2Icon as VolumeIcon,
  VolumeXIcon as VolumeMuteIcon,
} from "@animateicons/react/lucide";

export function GoogleLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 48 48"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M43.6 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11c-.5 2.7-2 5-4.3 6.5v5.3h7c4.1-3.8 6.4-9.4 6.4-15.8Z"
      />
      <path
        fill="#34A853"
        d="M24 44c5.9 0 10.8-2 14.4-5.3l-7-5.3c-1.9 1.3-4.3 2.1-7.4 2.1-5.7 0-10.5-3.8-12.2-8.9H4.6v5.5C8.2 39.2 15.5 44 24 44Z"
      />
      <path
        fill="#FBBC05"
        d="M11.8 26.6c-.4-1.3-.7-2.7-.7-4.1s.2-2.8.7-4.1v-5.5H4.6C3.1 15.9 2.2 19.1 2.2 22.5s.9 6.6 2.4 9.6l7.2-5.5Z"
      />
      <path
        fill="#EA4335"
        d="M24 10.5c3.2 0 6 1.1 8.2 3.2l6.1-6.1C34.8 4 29.9 2 24 2 15.5 2 8.2 6.8 4.6 14l7.2 5.5c1.7-5.1 6.5-9 12.2-9Z"
      />
    </svg>
  );
}
