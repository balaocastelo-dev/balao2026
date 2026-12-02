"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Category, buildCategoryTree } from "@/lib/utils";
import { 
  Menu, ChevronRight, ChevronDown, 
  Monitor, Smartphone, Gamepad, Speaker, Tv, Wifi, Printer, Home, Plug, HardDrive, Briefcase, Shield, List,
  Laptop, Cpu, Keyboard, Mouse, Watch, Tablet, Headphones, Camera, MonitorSmartphone,
  Tag, Wrench, Handshake,
  Lock, Ghost, Key, Armchair, Square, Disc, Mic, Cable, RefreshCcw, Usb, Backpack, Lightbulb, Zap, Video, Bell, Radio, Power, ToggleLeft, User, Star, Smile, Shirt, Coffee, Image, Gift, FileText, PenTool, Table, Move, CreditCard, Copy, Droplet, Cylinder, Scan, Gamepad2, Box, Server, Book, Feather, Aperture, CircuitBoard, MemoryStick, Fan, Network, Battery,
  Filter as FilterIcon, Check, XCircle, X, type LucideIcon
} from "lucide-react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { useSidebar } from "@/context/SidebarContext";

// --- Configuration & Icons ---

const iconMap: Record<string, LucideIcon> = {
  "Monitor": Monitor,
  "Smartphone": Smartphone,
  "Gamepad": Gamepad,
  "Speaker": Speaker,
  "Tv": Tv,
  "Wifi": Wifi,
  "Printer": Printer,
  "Home": Home,
  "Plug": Plug,
  "HardDrive": HardDrive,
  "Briefcase": Briefcase,
  "Shield": Shield,
  "List": List,
  "Apple": Laptop,
  "Notebooks": Laptop,
  "Notebooks Seminovos": Laptop,
  "iPhones Seminovos": Smartphone,
  "Computadores": Monitor,
  "Hardware": Cpu,
  "Acessórios": Keyboard,
  "Smartwatches": Watch,
  "Tablets": Tablet,
  "Fones": Headphones,
  "Câmeras": Camera,
  "Laptop": Laptop,
  "Cpu": Cpu,
  "Keyboard": Keyboard,
  "Mouse": Mouse,
  "Headphones": Headphones,
  "Watch": Watch,
  "Tablet": Tablet,
  "Camera": Camera,
  "Lock": Lock,
  "Ghost": Ghost,
  "Key": Key,
  "Armchair": Armchair,
  "Square": Square,
  "Disc": Disc,
  "Mic": Mic,
  "Cable": Cable,
  "RefreshCcw": RefreshCcw,
  "Usb": Usb,
  "Backpack": Backpack,
  "Lightbulb": Lightbulb,
  "Zap": Zap,
  "Video": Video,
  "Bell": Bell,
  "Radio": Radio,
  "Power": Power,
  "ToggleLeft": ToggleLeft,
  "User": User,
  "Star": Star,
  "Smile": Smile,
  "Shirt": Shirt,
  "Coffee": Coffee,
  "Image": Image,
  "Gift": Gift,
  "FileText": FileText,
  "PenTool": PenTool,
  "Table": Table,
  "Move": Move,
  "CreditCard": CreditCard,
  "Copy": Copy,
  "Droplet": Droplet,
  "Cylinder": Cylinder,
  "Scan": Scan,
  "Gamepad2": Gamepad2,
  "Box": Box,
  "Server": Server,
  "Book": Book,
  "Feather": Feather,
  "Aperture": Aperture,
  "CircuitBoard": CircuitBoard,
  "MemoryStick": MemoryStick,
  "Fan": Fan,
  "Network": Network,
  "Battery": Battery
};

interface SidebarProps {
  categories: Category[];
  mobileOnly?: boolean;
  availableTags?: { name: string; count: number }[];
  selectedTags?: string[];
}

export default function Sidebar({ categories, mobileOnly = false, availableTags: propTags, selectedTags: propSelectedTags }: SidebarProps) {
  const dbTree = buildCategoryTree(categories);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isOpen, closeSidebar, availableTags: contextTags } = useSidebar();
  
  // State for expanded categories
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // Merge tags
  const availableTags = propTags || contextTags;
  const urlTags = searchParams.get('tags')?.split(',').filter(Boolean) || [];
  const selectedTags = propSelectedTags || urlTags;
  const currentCategory = searchParams.get("category");

  // --- Helpers ---

  const getIcon = (iconName?: string) => {
    if (!iconName) return null;
    const IconComponent = iconMap[iconName] || iconMap[Object.keys(iconMap).find(k => iconName.includes(k)) || ""] || null;
    return IconComponent ? <IconComponent size={18} /> : null;
  };

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleTagToggle = (tagName: string) => {
    const params = new URLSearchParams(searchParams.toString());
    const currentTags = params.get('tags')?.split(',') || [];
    const newTags = currentTags.includes(tagName) 
      ? currentTags.filter(t => t !== tagName)
      : [...currentTags, tagName];
    
    if (newTags.length > 0) params.set('tags', newTags.join(','));
    else params.delete('tags');
    
    if (params.has('page')) params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const clearFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('tags');
    if (params.has('page')) params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  // --- Data Preparation ---

  const allProductsItem: Category = {
    id: "all-products",
    name: "Todos os Produtos",
    slug: "todos-os-produtos",
    parent_id: null,
    display_order: -1,
    active: true,
    children: [],
    icon: "List"
  };

  const tree = [allProductsItem, ...dbTree];

  // --- Components ---

  const CategoryNode = ({ node, level }: { node: Category, level: number }) => {
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = expanded[node.id];
    // Active state logic
    const isActive = currentCategory === node.name || (!!pathname && pathname.startsWith("/categoria/") && !!node.slug && pathname.endsWith(`/${node.slug}`));
    
    const Icon = level === 0 ? getIcon(node.icon || node.name) : null;
    const isLongLabel = node.name.toLowerCase().includes('30 minutos') || node.name.toLowerCase().includes('entregas');

    return (
      <div className="w-full">
        <div 
           className={`
             group mx-2 flex items-center justify-between rounded-xl px-3 py-2.5 text-sm transition-all duration-200 cursor-pointer select-none
             ${isActive 
               ? 'bg-[var(--home-primary-soft)] text-[var(--home-accent)] font-semibold ring-1 ring-[var(--home-border-strong)]' 
               : 'text-[var(--site-muted)] hover:bg-[var(--site-panel-muted)] hover:text-[var(--site-text)]'}
           `}
           style={{ paddingLeft: level === 0 ? '12px' : `${level * 14 + 12}px` }}
        >
          <Link 
              href={`/categoria/${encodeURIComponent(node.slug)}`} 
              className={`flex-1 flex items-center gap-3 ${isLongLabel ? '' : 'truncate'}`}
              onClick={closeSidebar}
          >
              {Icon && <span className={`${isActive ? 'text-[#E60012]' : 'text-[var(--site-muted)] group-hover:text-[var(--site-soft)]'}`}>{Icon}</span>}
              <span className={isLongLabel ? 'text-[11px] leading-tight font-bold' : ''}>{node.name}</span>
           </Link>
           
           {hasChildren && (
               <button 
                   onClick={(e) => toggleExpand(node.id, e)}
                   className={`p-1 rounded-full transition-colors ${isActive ? 'hover:bg-red-950/45 text-red-400' : 'hover:bg-[var(--site-panel-muted)] text-[var(--site-muted)]'}`}
               >
                   {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
               </button>
           )}
        </div>
        
        {/* Animated Submenu */}
        <div className={`grid transition-all duration-300 ease-in-out ${hasChildren && isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
           <div className="overflow-hidden">
               {node.children?.map(child => (
                   <CategoryNode key={child.id} node={child} level={level + 1} />
               ))}
           </div>
        </div>
      </div>
    );
  };

  const CustomLink = ({ href, icon: Icon, label }: { href: string, icon: LucideIcon, label: string }) => {
    const isActive = pathname === href;
    const isLongLabel = label.toLowerCase().includes('30 minutos') || label.toLowerCase().includes('entregas');

    return (
      <Link 
        href={href} 
        className={`
          mx-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all duration-200
          ${isActive 
            ? 'bg-[var(--home-primary-soft)] text-[var(--home-accent)] font-semibold ring-1 ring-[var(--home-border-strong)]' 
            : 'text-[var(--site-muted)] hover:bg-[var(--site-panel-muted)] hover:text-[var(--site-text)]'}
        `}
        onClick={closeSidebar}
      >
        <span className={`${isActive ? 'text-[#E60012]' : 'text-[var(--site-muted)]'}`}><Icon size={18} /></span>
        <span className={isLongLabel ? 'text-[11px] leading-tight font-bold' : ''}>{label}</span>
      </Link>
    );
  };

  // --- Render ---

  // Desktop View (Static)
  if (!mobileOnly) {
    return (
      <aside className="site-surface sticky top-24 hidden h-fit w-64 flex-col rounded-[1.6rem] shadow-lg lg:flex">
        <div className="border-b border-[var(--site-border)] bg-[var(--site-panel-muted)] p-4">
          <div className="flex items-center gap-2 font-bold text-[var(--site-text)]">
            <List size={20} className="text-[#E60012]" />
            <span>Departamentos</span>
          </div>
        </div>
        
        <div className="py-3">
          {tree.map(node => <CategoryNode key={node.id} node={node} level={0} />)}
          
          <div className="mx-4 my-2 border-t border-[var(--site-border)]" />
          
          <div className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--site-muted)]">Serviços</div>
          <CustomLink href="/blog" icon={Book} label="Blog" />
          <CustomLink href="/premium" icon={Star} label="Premium" />
          <CustomLink href="/ia-local" icon={MemoryStick} label="IA Local" />
          <CustomLink href="/vitrine" icon={Image} label="Vitrine" />
          <CustomLink href="/servicos-e-ofertas" icon={Gift} label="Serviços e Ofertas" />
          <CustomLink href="/pcgamer" icon={Gamepad} label="PC Gamer" />
          <CustomLink href="/notebooks" icon={Laptop} label="Notebooks" />
          <CustomLink href="/promocao" icon={Tag} label="Promoção" />
          <CustomLink href="/manutencao" icon={Wrench} label="Manutenção" />
          <CustomLink href="/upgrade-ssd" icon={HardDrive} label="Upgrade de SSD" />
          <CustomLink href="/formatacao" icon={Wrench} label="Formatação" />
            <CustomLink href="/qual-pc-gamer" icon={Gamepad} label="Qual PC gamer" />
            <CustomLink href="/quiz" icon={MonitorSmartphone} label="Qual PC é ideal" />
            <CustomLink href="/consignados" icon={RefreshCcw} label="Consignados" />
          <CustomLink href="/consignacao" icon={Handshake} label="Consignação" />
          <CustomLink href="/carregadores" icon={Battery} label="Carregadores" />
          <CustomLink href="/microsoft" icon={Key} label="Licenças Microsoft" />
          <CustomLink href="/microsoft/windows" icon={Key} label="Windows" />
          <CustomLink href="/microsoft/windows-server" icon={Key} label="Windows Server" />
          <CustomLink href="/microsoft/office-365" icon={Key} label="Office e 365" />
          <CustomLink href="/assistenciagames" icon={Gamepad2} label="Assistência Games" />
          <CustomLink href="/toner" icon={Printer} label="Toners" />
          <CustomLink href="/reparoapple" icon={Smartphone} label="Serviços Apple" />
          <CustomLink href="/macbook" icon={Laptop} label="MacBook" />
          <CustomLink href="/imac" icon={Laptop} label="iMac" />
          <CustomLink href="/iphone" icon={Smartphone} label="iPhone" />
          <CustomLink href="/android" icon={Smartphone} label="Android" />
          <CustomLink href="/iphone" icon={Zap} label="Troca de Tela & Bateria" />
          <CustomLink href="/recuperacaodados" icon={HardDrive} label="Recuperação de Dados" />
          <CustomLink href="/montagempc" icon={Cpu} label="Montagem PC Gamer" />
          <CustomLink href="/sistemas" icon={CircuitBoard} label="Sites & Sistemas" />
          <CustomLink href="/pcgamer3d" icon={Box} label="PC Gamer 3D" />
                  <CustomLink href="/wendell/apple" icon={Laptop} label="Especialista Apple" />

            {availableTags && availableTags.length > 0 && (
            <div className="mx-4 mt-4 border-t border-[var(--site-border)] pt-4">
              <div className="flex items-center justify-between mb-3">
                 <div className="flex items-center gap-2 text-sm font-bold text-[var(--site-soft)]">
                    <FilterIcon size={16} className="text-[#E60012]" />
                    <span>Filtros</span>
                 </div>
                 {selectedTags.length > 0 && (
                    <button onClick={clearFilters} className="text-xs text-red-600 hover:text-red-800 font-medium flex items-center gap-1">
                      <XCircle size={12} /> Limpar
                    </button>
                 )}
              </div>
              <div className="space-y-1">
                {availableTags.map(tag => {
                   const isSelected = selectedTags.includes(tag.name);
                   return (
                     <div key={tag.name} onClick={() => handleTagToggle(tag.name)} className="flex items-center gap-2 py-1.5 cursor-pointer group">
                        <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-[#E60012] border-[#E60012]' : 'bg-zinc-900 border-zinc-800 group-hover:border-red-500'}`}>
                           {isSelected && <Check size={10} className="text-white" strokeWidth={3} />}
                        </div>
                        <span className={`text-sm flex-1 truncate ${isSelected ? 'font-medium text-[var(--site-text)]' : 'text-[var(--site-muted)] group-hover:text-[var(--site-soft)]'}`}>{tag.name}</span>
                        <span className="rounded-full bg-[var(--site-panel-muted)] px-1.5 text-[10px] text-[var(--site-muted)]">{tag.count}</span>
                     </div>
                   );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    );
  }

  // Mobile View (Overlay + Drawer)
  return (
    <>
      {/* Backdrop */}
      <div 
        className={`fixed inset-0 bg-black/60 z-[9990] transition-opacity duration-300 lg:hidden backdrop-blur-sm
          ${isOpen ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'}
        `}
        onClick={closeSidebar}
      />

      {/* Drawer */}
      <aside className={`
          fixed inset-y-0 left-0 z-[10000] w-[85%] max-w-[320px] flex flex-col transform bg-[var(--site-panel)] shadow-2xl transition-transform duration-300 ease-out lg:hidden
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
         {/* Mobile Header */}
         <div className="p-4 bg-[#E60012] text-white flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2 font-bold text-lg">
              <Menu size={24} />
              <span>Menu</span>
            </div>
            <button onClick={closeSidebar} className="p-1 hover:bg-white/20 rounded-full transition-colors">
               <X size={24} />
            </button>
         </div>

         {/* Mobile Content */}
         <div className="flex-1 overflow-y-auto py-4">
            <div className="px-4 mb-2 text-xs font-bold text-zinc-500 uppercase tracking-wider">Categorias</div>
            {tree.map(node => <CategoryNode key={node.id} node={node} level={0} />)}
            
            <div className="my-4 border-t border-zinc-800 mx-4" />
            
            <div className="px-4 mb-2 text-xs font-bold text-zinc-500 uppercase tracking-wider">Serviços</div>
            <CustomLink href="/blog" icon={Book} label="Blog" />
            <CustomLink href="/premium" icon={Star} label="Premium" />
            <CustomLink href="/ia-local" icon={MemoryStick} label="IA Local" />
            <CustomLink href="/vitrine" icon={Image} label="Vitrine" />
            <CustomLink href="/servicos-e-ofertas" icon={Gift} label="Serviços e Ofertas" />
            <CustomLink href="/pcgamer" icon={Gamepad} label="PC Gamer" />
            <CustomLink href="/notebooks" icon={Laptop} label="Notebooks" />
            <CustomLink href="/promocao" icon={Tag} label="Promoção" />
            <CustomLink href="/manutencao" icon={Wrench} label="Manutenção" />
            <CustomLink href="/upgrade-ssd" icon={HardDrive} label="Upgrade de SSD" />
            <CustomLink href="/formatacao" icon={Wrench} label="Formatação" />
            <CustomLink href="/qual-pc-gamer" icon={Gamepad} label="Qual PC gamer" />
            <CustomLink href="/quiz" icon={MonitorSmartphone} label="Qual PC é ideal" />
            <CustomLink href="/microsoft" icon={Key} label="Licenças Microsoft" />
            <CustomLink href="/microsoft/windows" icon={Key} label="Windows" />
            <CustomLink href="/microsoft/windows-server" icon={Key} label="Windows Server" />
            <CustomLink href="/microsoft/office-365" icon={Key} label="Office e 365" />
            <CustomLink href="/consignados" icon={RefreshCcw} label="Consignados" />
            <CustomLink href="/consignacao" icon={Handshake} label="Consignação" />
            <CustomLink href="/assistenciagames" icon={Gamepad2} label="Assistência Games" />
            <CustomLink href="/toner" icon={Printer} label="Toners" />
            <CustomLink href="/reparoapple" icon={Smartphone} label="Serviços Apple" />
            <CustomLink href="/macbook" icon={Laptop} label="MacBook" />
            <CustomLink href="/imac" icon={Laptop} label="iMac" />
            <CustomLink href="/iphone" icon={Smartphone} label="iPhone" />
            <CustomLink href="/android" icon={Smartphone} label="Android" />
            <CustomLink href="/iphone" icon={Zap} label="Troca de Tela & Bateria" />
            <CustomLink href="/recuperacaodados" icon={HardDrive} label="Recuperação de Dados" />
            <CustomLink href="/montagempc" icon={Cpu} label="Montagem PC Gamer" />
            <CustomLink href="/sistemas" icon={CircuitBoard} label="Sites & Sistemas" />
            <CustomLink href="/pcgamer3d" icon={Box} label="PC Gamer 3D" />
                  <CustomLink href="/wendell/apple" icon={Laptop} label="Especialista Apple" />

                       {availableTags && availableTags.length > 0 && (
            <div className="mt-6 pt-4 border-t border-zinc-800 mx-4 bg-zinc-900/40 p-4 rounded-lg">
              <div className="flex items-center justify-between mb-3">
                 <div className="flex items-center gap-2 text-sm font-bold text-zinc-300">
                    <FilterIcon size={16} className="text-[#E60012]" />
                    <span>Filtros</span>
                 </div>
                 {selectedTags.length > 0 && (
                    <button onClick={clearFilters} className="text-xs text-red-600 hover:text-red-800 font-medium flex items-center gap-1">
                      <XCircle size={12} /> Limpar
                    </button>
                 )}
              </div>
              <div className="space-y-2">
                {availableTags.map(tag => {
                   const isSelected = selectedTags.includes(tag.name);
                   return (
                     <div key={tag.name} onClick={() => handleTagToggle(tag.name)} className="flex items-center gap-3 py-2 cursor-pointer border-b border-zinc-900 last:border-0">
                        <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-[#E60012] border-[#E60012]' : 'bg-zinc-900 border-zinc-800'}`}>
                           {isSelected && <Check size={12} className="text-white" strokeWidth={3} />}
                        </div>
                        <span className={`text-sm flex-1 truncate ${isSelected ? 'font-medium text-zinc-100' : 'text-zinc-400'}`}>{tag.name}</span>
                        <span className="text-xs text-zinc-400 bg-zinc-900 px-2 py-0.5 rounded-full">{tag.count}</span>
                     </div>
                   );
                })}
              </div>
            </div>
          )}
         </div>
         
         {/* Mobile Footer (Account/Help) */}
         <div className="border-t border-[var(--site-border)] bg-[var(--site-panel-muted)] p-4">
             <Link href="/fale-conosco" className="flex items-center gap-3 text-[var(--site-muted)] hover:text-[#E60012]" onClick={closeSidebar}>
                  <User size={20} />
                  <span className="font-medium">Fale Conosco</span>
             </Link>
         </div>
      </aside>
    </>
  );
}
