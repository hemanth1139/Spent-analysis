import {
  Car,
  Clapperboard,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Layers,
  Receipt,
  Shield,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';

interface CategoryIconTileProps {
  category: string;
  size?: 'sm' | 'md';
  className?: string;
}

interface TileStyle {
  icon: typeof Utensils;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  barClass: string;
}

function getTileStyle(category: string): TileStyle {
  switch (category) {
    case 'Food & Dining':
      return {
        icon: Utensils,
        colorClass: 'text-cat-food',
        bgClass: 'bg-cat-food/15',
        borderClass: 'border-cat-food/35',
        barClass: 'bg-cat-food',
      };
    case 'Groceries':
      return {
        icon: ShoppingBasket,
        colorClass: 'text-cat-groceries',
        bgClass: 'bg-cat-groceries/15',
        borderClass: 'border-cat-groceries/35',
        barClass: 'bg-cat-groceries',
      };
    case 'Transportation & Travel':
      return {
        icon: Car,
        colorClass: 'text-cat-transport',
        bgClass: 'bg-cat-transport/15',
        borderClass: 'border-cat-transport/35',
        barClass: 'bg-cat-transport',
      };
    case 'Education & College':
      return {
        icon: GraduationCap,
        colorClass: 'text-cat-education',
        bgClass: 'bg-cat-education/15',
        borderClass: 'border-cat-education/35',
        barClass: 'bg-cat-education',
      };
    case 'Entertainment & Subscriptions':
      return {
        icon: Clapperboard,
        colorClass: 'text-cat-entertainment',
        bgClass: 'bg-cat-entertainment/15',
        borderClass: 'border-cat-entertainment/35',
        barClass: 'bg-cat-entertainment',
      };
    case 'Mobile & Internet':
      return {
        icon: Smartphone,
        colorClass: 'text-cat-mobile',
        bgClass: 'bg-cat-mobile/15',
        borderClass: 'border-cat-mobile/35',
        barClass: 'bg-cat-mobile',
      };
    case 'Pharmacy & Healthcare':
      return {
        icon: HeartPulse,
        colorClass: 'text-expense',
        bgClass: 'bg-expense/15',
        borderClass: 'border-expense/35',
        barClass: 'bg-expense',
      };
    case 'Online Shopping':
      return {
        icon: ShoppingBag,
        colorClass: 'text-accent',
        bgClass: 'bg-accent/15',
        borderClass: 'border-accent/35',
        barClass: 'bg-accent',
      };
    case 'Investments':
      return {
        icon: TrendingUp,
        colorClass: 'text-stocks',
        bgClass: 'bg-stocks/15',
        borderClass: 'border-stocks/35',
        barClass: 'bg-stocks',
      };
    case 'Insurance':
    case 'Insurance & LIC':
      return {
        icon: Shield,
        colorClass: 'text-lic',
        bgClass: 'bg-lic/15',
        borderClass: 'border-lic/35',
        barClass: 'bg-lic',
      };
    case 'Personal Care':
      return {
        icon: UserCheck,
        colorClass: 'text-accent-2',
        bgClass: 'bg-accent-2/15',
        borderClass: 'border-accent-2/35',
        barClass: 'bg-accent-2',
      };
    case 'Family & Friends':
      return {
        icon: Users,
        colorClass: 'text-cashback',
        bgClass: 'bg-cashback/15',
        borderClass: 'border-cashback/35',
        barClass: 'bg-cashback',
      };
    case 'Other Bills':
    case 'Service & Account Charges':
      return {
        icon: Receipt,
        colorClass: 'text-fg-muted',
        bgClass: 'bg-surface-hover',
        borderClass: 'border-border-hover',
        barClass: 'bg-fg-muted',
      };
    case 'Cashback Earned':
      return {
        icon: Sparkles,
        colorClass: 'text-cashback',
        bgClass: 'bg-cashback/15',
        borderClass: 'border-cashback/35',
        barClass: 'bg-cashback',
      };
    case 'Pocket Money':
    case 'Other Income':
    case 'Income / Credits':
      return {
        icon: Wallet,
        colorClass: 'text-income',
        bgClass: 'bg-income/15',
        borderClass: 'border-income/35',
        barClass: 'bg-income',
      };
    case 'Scholarship':
    case 'Freelancing':
      return {
        icon: Landmark,
        colorClass: 'text-mf',
        bgClass: 'bg-mf/15',
        borderClass: 'border-mf/35',
        barClass: 'bg-mf',
      };
    case 'Gifts Received':
      return {
        icon: Gift,
        colorClass: 'text-income',
        bgClass: 'bg-income/15',
        borderClass: 'border-income/35',
        barClass: 'bg-income',
      };
    case 'Rent':
      return {
        icon: Home,
        colorClass: 'text-cat-education',
        bgClass: 'bg-cat-education/15',
        borderClass: 'border-cat-education/35',
        barClass: 'bg-cat-education',
      };
    default:
      return {
        icon: Layers,
        colorClass: 'text-fg-muted',
        bgClass: 'bg-surface-hover',
        borderClass: 'border-border',
        barClass: 'bg-accent',
      };
  }
}

export function getCategoryBarClass(category: string): string {
  return getTileStyle(category).barClass;
}

export function getCategoryTextClass(category: string): string {
  return getTileStyle(category).colorClass;
}

export function CategoryIconTile({
  category,
  size = 'md',
  className = '',
}: CategoryIconTileProps) {
  const { icon: Icon, colorClass, bgClass, borderClass } = getTileStyle(category);
  const dim = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 sm:h-10 sm:w-10 rounded-xl';
  const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-4 w-4 sm:h-[18px] sm:w-[18px]';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border ${dim} ${bgClass} ${borderClass} ${colorClass} ${className}`.trim()}
      aria-hidden="true"
    >
      <Icon className={iconSize} strokeWidth={2} />
    </span>
  );
}
