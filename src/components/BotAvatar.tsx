import {
  Compass,
  Code2,
  Cpu,
  Layers,
  Shield,
  Sparkles,
  Terminal,
  User,
  Zap,
} from 'lucide-react';
import { BOT_COLORS } from '../data/defaults';
import { BotColorKey, BotIconName } from '../types/chat';

interface BotAvatarProps {
  icon?: BotIconName;
  color?: BotColorKey;
  isUser?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function BotAvatar({
  icon = 'zap',
  color = 'blue',
  isUser = false,
  size = 'md',
}: BotAvatarProps) {
  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 rounded-md'
      : size === 'lg'
      ? 'w-10 h-10 rounded-lg'
      : 'w-8 h-8 rounded-lg';

  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';

  if (isUser) {
    return (
      <div
        className={`${sizeClass} shrink-0 flex items-center justify-center bg-zinc-800 border border-zinc-700 text-zinc-100`}
      >
        <User className={iconSize} />
      </div>
    );
  }

  const palette = BOT_COLORS[color] ?? BOT_COLORS.blue;

  const renderIcon = () => {
    switch (icon) {
      case 'code':
        return <Code2 className={iconSize} />;
      case 'sparkles':
        return <Sparkles className={iconSize} />;
      case 'compass':
        return <Compass className={iconSize} />;
      case 'cpu':
        return <Cpu className={iconSize} />;
      case 'layers':
        return <Layers className={iconSize} />;
      case 'shield':
        return <Shield className={iconSize} />;
      case 'terminal':
        return <Terminal className={iconSize} />;
      case 'zap':
      default:
        return <Zap className={iconSize} />;
    }
  };

  return (
    <div
      className={`${sizeClass} shrink-0 flex items-center justify-center border ${palette.bg} ${palette.border} ${palette.text}`}
    >
      {renderIcon()}
    </div>
  );
}
