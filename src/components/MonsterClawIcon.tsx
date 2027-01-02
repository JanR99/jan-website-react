interface MonsterClawIconProps {
    size?: number;
    className?: string;
}

/** Stylized three-slash emblem inspired by the metallic embossed look of white energy cans. */
export default function MonsterClawIcon({ size = 18, className }: MonsterClawIconProps) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            className={className}
            aria-hidden="true"
        >
            <path
                d="M5.4 3.6c1.5 1.1 2.2 2.4 2.1 4.4-.1 3.2-.6 7.4-.2 12.2.1.6-.6.9-1 .4-1.3-2-1.8-6.4-1.7-11.9 0-2-.5-3.4-1.2-4.3-.3-.4.2-1.1.7-.9l1.3.1Z"
                fill="currentColor"
            />
            <path
                d="M11.6 2.8c1.6 1 2.4 2.5 2.3 4.8-.1 3.9-.6 8.3-.2 13.4.1.6-.7.9-1 .4-1.4-2.1-1.9-7.1-1.8-13.1 0-2.1-.5-3.6-1.2-4.6-.3-.5.2-1.2.8-1l1.1.1Z"
                fill="currentColor"
            />
            <path
                d="M18.2 3.8c1.3 1 2 2.3 1.9 4.2-.1 3.1-.5 7.1-.2 11.7.1.6-.6.9-1 .4-1.2-1.9-1.7-6.1-1.6-11.4 0-1.9-.5-3.3-1.1-4.1-.3-.4.2-1.1.7-.9l1.3.1Z"
                fill="currentColor"
            />
        </svg>
    );
}
