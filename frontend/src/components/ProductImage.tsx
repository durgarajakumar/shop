'use client';

import React, { useState } from 'react';
import { BookOpen, BookMarked, Gift, NotebookPen, Shirt, Package } from 'lucide-react';

interface ProductImageProps {
  src?: string;
  alt: string;
  categoryName?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'card';
  className?: string;
}

function getCategoryPlaceholder(categoryName = '', productName = '') {
  const text = `${categoryName} ${productName}`.toLowerCase();
  if (text.includes('study')) {
    return {
      Icon: BookMarked,
      bg: 'bg-teal-50 text-[#0D9488] border-teal-200',
      label: 'Study Bible',
    };
  }
  if (text.includes('bible')) {
    return {
      Icon: BookOpen,
      bg: 'bg-slate-100 text-[#0F172A] border-slate-200',
      label: 'Bible',
    };
  }
  if (text.includes('journal') || text.includes('notebook') || text.includes('stationery') || text.includes('bookmark')) {
    return {
      Icon: NotebookPen,
      bg: 'bg-amber-50 text-amber-700 border-amber-200',
      label: 'Stationery',
    };
  }
  if (text.includes('gift') || text.includes('cross') || text.includes('frame') || text.includes('plaque')) {
    return {
      Icon: Gift,
      bg: 'bg-rose-50 text-rose-700 border-rose-200',
      label: 'Christian Gift',
    };
  }
  if (text.includes('apparel') || text.includes('tee') || text.includes('shirt') || text.includes('tote')) {
    return {
      Icon: Shirt,
      bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      label: 'Apparel',
    };
  }
  return {
    Icon: Package,
    bg: 'bg-slate-100 text-slate-600 border-slate-200',
    label: categoryName || 'Product',
  };
}

export function ProductImage({
  src,
  alt,
  categoryName = '',
  size = 'sm',
  className = '',
}: ProductImageProps) {
  const [errored, setErrored] = useState(false);

  const sizeClasses = {
    xs: 'w-8 h-8 rounded-md',
    sm: 'w-11 h-11 rounded-lg',
    md: 'w-16 h-16 rounded-xl',
    lg: 'w-24 h-24 rounded-xl',
    card: 'w-full aspect-square rounded-xl',
  }[size];

  const iconSizes = {
    xs: 'w-3.5 h-3.5',
    sm: 'w-5 h-5',
    md: 'w-7 h-7',
    lg: 'w-10 h-10',
    card: 'w-12 h-12',
  }[size];

  if (src && !errored) {
    return (
      <div
        className={`relative overflow-hidden border border-slate-200 bg-slate-50 shrink-0 ${sizeClasses} ${className}`}
      >
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setErrored(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const placeholder = getCategoryPlaceholder(categoryName, alt);
  const Icon = placeholder.Icon;

  return (
    <div
      title={`${alt} (${placeholder.label})`}
      className={`flex flex-col items-center justify-center border shrink-0 select-none ${placeholder.bg} ${sizeClasses} ${className}`}
    >
      <Icon className={iconSizes} />
      {size === 'card' && (
        <span className="mt-1.5 text-[11px] font-medium opacity-80 px-2 text-center truncate max-w-full">
          {placeholder.label}
        </span>
      )}
    </div>
  );
}
