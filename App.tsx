import React, { useState, useMemo, useEffect } from 'react';
import { ShoppingCart, Home, User } from 'lucide-react';
import { Product, Order, Inventory, CartItems, ViewState, ProfileTabState, NewProductForm } from './types';
import { INITIAL_CATALOG } from './constants';
import { ProductCard } from './components/ProductCard';
import { CartDrawer } from './components/CartDrawer';
import { AdminPanel } from './components/AdminPanel';
import { Toast } from './components/Toast';

export default function App() {
  const [activeCategory, setActiveCategory] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [cart, setCart] = useState<CartItems>({});
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [view, setView] = useState<ViewState>("home");
  const [profileTab, setProfileTab] = useState<ProfileTabState>("history");
  
  // UI States for adding/editing
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  
  const [newProductForm, setNewProductForm] = useState<NewProductForm>({
    name: "",
    price: "",
    category: "Hair Care",
    brand: "",
    size: "",
    desc: ""
  });

  // Persistent State
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem('cosmetic_king_products');
      return saved ? JSON.parse(saved) : INITIAL_CATALOG;
    } catch (e) { return INITIAL_CATALOG; }
  });

  const [orderHistory, setOrderHistory] = useState<Order[]>(() => {
    try {
      const saved = localStorage.getItem('cosmetic_king_history');
      return saved ? JSON.parse(saved) : [];
    } catch (e) { return []; }
  });

  const [inventory, setInventory] = useState<Inventory>(() => {
    try {
      const saved = localStorage.getItem('cosmetic_king_inventory');
      return saved ? JSON.parse(saved) : {};
    } catch (e) { return {}; }
  });

  useEffect(() => {
    localStorage.setItem('cosmetic_king_products', JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    localStorage.setItem('cosmetic_king_history', JSON.stringify(orderHistory));
  }, [orderHistory]);

  useEffect(() => {
    localStorage.setItem('cosmetic_king_inventory', JSON.stringify(inventory));
  }, [inventory]);

  // Helpers
  const getStock = (id: number) => inventory[id] !== undefined ? inventory[id] : 50;
  const updateStock = (id: number, newQty: number) => setInventory(prev => ({ ...prev, [id]: newQty }));

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2500);
  };

  const copyToClipboard = (text: string) => {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      const successful = document.execCommand('copy');
      showToast(successful ? "Copied!" : "Copy failed");
    } catch (err) {
      showToast("Copy error");
    }
    document.body.removeChild(textArea);
  };

  const categories = ["All", ...new Set(products.map(p => p.category))].sort();

  const filteredProducts = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return products.filter(product => {
      const matchesSearch = product.name.toLowerCase().includes(term) ||
                            product.brand.toLowerCase().includes(term);
      const matchesCategory = activeCategory === "All" || product.category === activeCategory;
      return matchesSearch && matchesCategory;
    });
  }, [searchTerm, activeCategory, products]);

  // Actions
  const addToCart = (product: Product) => {
    const currentStock = getStock(product.id);
    const currentInCart = cart[product.id] || 0;
    if (currentInCart >= currentStock) {
      showToast("Out of Stock!");
      return;
    }
    setCart(prev => ({ ...prev, [product.id]: (prev[product.id] || 0) + 1 }));
    showToast(`Added ${product.name}`);
  };

  const removeFromCart = (productId: number) => {
    setCart(prev => {
      const newCart = { ...prev };
      if (newCart[productId] > 1) newCart[productId]--;
      else delete newCart[productId];
      return newCart;
    });
  };

  const totalItems = (Object.values(cart) as number[]).reduce((a, b) => a + b, 0);
  const totalPrice = Object.entries(cart).reduce((total, [id, qty]) => {
    const product = products.find(p => p.id === parseInt(id));
    return total + (product ? product.price * (qty as number) : 0);
  }, 0);

  const handleCheckout = () => {
    const newInventory = { ...inventory };
    let hasError = false;

    Object.entries(cart).forEach(([id, qty]) => {
      const productId = parseInt(id);
      const quantity = qty as number;
      const currentStock = newInventory[productId] !== undefined ? newInventory[productId] : 50;
      if (currentStock < quantity) hasError = true;
      newInventory[productId] = Math.max(0, currentStock - quantity);
    });

    if (hasError) showToast("Stock mismatch. Inventory updated.");
    setInventory(newInventory);

    const newOrder: Order = {
      id: Date.now(),
      date: new Date().toLocaleDateString('en-GB'),
      time: new Date().toLocaleTimeString(),
      items: cart,
      total: totalPrice
    };
    setOrderHistory(prev => [newOrder, ...prev]);

    let text = `*🛍️ COSMETIC KING ORDER* \n`;
    text += `📅 Date: ${newOrder.date} at ${newOrder.time}\n------------------------------\n`;
    let idx = 1;
    Object.entries(cart).forEach(([id, qty]) => {
      const p = products.find(x => x.id === parseInt(id));
      const quantity = qty as number;
      if (p) {
        text += `*${idx}. ${p.name} (${p.size})*\n   ${quantity} x ${p.price} = ${p.price * quantity}\n`;
        idx++;
      }
    });
    text += `------------------------------\n*💰 GRAND TOTAL: ${totalPrice}*\n------------------------------\nCustomer Signature:`;

    copyToClipboard(text);
    setCart({});
    setIsCartOpen(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, productId: number | null) => {
    const file = e.target.files?.[0];
    if (file && productId) {
      if (file.size > 800000) {
        showToast("Image too large (Max 800KB)");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setProducts(prev => prev.map(p => p.id === productId ? { ...p, image: base64String } : p));
        showToast("Image Uploaded!");
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddNewProduct = () => {
    if (!newProductForm.name || !newProductForm.price) {
      showToast("Name and Price are required");
      return;
    }
    const price = parseInt(newProductForm.price);
    const newProduct: Product = {
      id: Date.now(),
      name: newProductForm.name,
      price: price,
      mrp: Math.floor(price * 1.4),
      off: 30,
      category: newProductForm.category,
      brand: newProductForm.brand || "Generic",
      size: newProductForm.size || "Standard",
      desc: newProductForm.desc || "New Product",
      image: null
    };

    setProducts(prev => [newProduct, ...prev]);
    updateStock(newProduct.id, 50);
    setNewProductForm({ name: "", price: "", category: "Hair Care", brand: "", size: "", desc: "" });
    setIsAddingProduct(false);
    showToast("Product Created!");
  };

  return (
    <div className="min-h-screen bg-[#0f172a] font-sans flex justify-center overflow-hidden">
      
      {/* Background Mesh */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-20%] left-[-20%] w-[80%] h-[80%] bg-indigo-500/20 rounded-full blur-[120px] animate-pulse"></div>
        <div className="absolute bottom-[-20%] right-[-20%] w-[80%] h-[80%] bg-pink-500/20 rounded-full blur-[120px] animate-pulse delay-1000"></div>
      </div>

      <div className="w-full max-w-md h-screen relative z-10 flex flex-col">
        
        {/* HEADER */}
        <header className="absolute top-0 left-0 right-0 z-30 px-6 py-6 pt-12 bg-gradient-to-b from-black/60 to-transparent">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-white font-black text-2xl tracking-tight">
              COSMETIC <span className="text-pink-500">KING</span>
            </h1>
            
            <button 
              onClick={() => setIsCartOpen(true)}
              className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/80 hover:bg-white/20 transition-all relative"
            >
              <ShoppingCart size={20} strokeWidth={1.5} />
              {totalItems > 0 && (
                <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-pink-500 rounded-full border border-black"></span>
              )}
            </button>
          </div>

          {view === 'home' && (
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 mask-linear-fade">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`text-sm font-medium transition-all whitespace-nowrap ${
                    activeCategory === cat
                      ? "text-white border-b-2 border-pink-500 pb-1"
                      : "text-white/40 hover:text-white/70"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </header>

        {/* MAIN CONTENT */}
        <main className="flex-1 overflow-y-auto no-scrollbar pt-44 pb-32 px-4 scroll-smooth">
          
          {view === 'home' ? (
            <div className="grid grid-cols-2 gap-4">
              {filteredProducts.map((product) => {
                const inCart = cart[product.id] || 0;
                const stock = getStock(product.id);

                return (
                  <ProductCard
                    key={product.id}
                    product={product}
                    inCart={inCart}
                    stock={stock}
                    onAddToCart={addToCart}
                    onRemoveFromCart={removeFromCart}
                  />
                );
              })}
            </div>
          ) : (
            <AdminPanel
              profileTab={profileTab}
              setProfileTab={setProfileTab}
              orderHistory={orderHistory}
              products={products}
              inventory={inventory}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              isAddingProduct={isAddingProduct}
              setIsAddingProduct={setIsAddingProduct}
              newProductForm={newProductForm}
              setNewProductForm={setNewProductForm}
              onAddNewProduct={handleAddNewProduct}
              onClearHistory={() => setOrderHistory([])}
              onUpdateStock={updateStock}
              onImageUpload={handleImageUpload}
              editingProductId={editingProductId}
              setEditingProductId={setEditingProductId}
            />
          )}

        </main>

        {/* FLOATING NAV */}
        <div className="fixed bottom-8 left-1/2 transform -translate-x-1/2 bg-white/10 backdrop-blur-xl border border-white/10 rounded-2xl px-6 py-3 flex items-center gap-8 shadow-2xl z-40">
          <button onClick={() => setView('home')} className={`transition-colors relative ${view === 'home' ? 'text-white' : 'text-white/40 hover:text-white'}`}>
            <Home size={24} strokeWidth={1.5} />
            {view === 'home' && <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-1 h-1 bg-white rounded-full"></span>}
          </button>
          <div className="w-px h-6 bg-white/10"></div>
          <button onClick={() => setIsCartOpen(true)} className="text-white/40 hover:text-white relative">
            <ShoppingCart size={24} strokeWidth={1.5} />
            {totalItems > 0 && <span className="absolute -top-1 -right-1 w-2 h-2 bg-pink-500 rounded-full animate-bounce"></span>}
          </button>
          <div className="w-px h-6 bg-white/10"></div>
          <button onClick={() => setView('profile')} className={`transition-colors relative ${view === 'profile' ? 'text-white' : 'text-white/40 hover:text-white'}`}>
            <User size={24} strokeWidth={1.5} />
            {view === 'profile' && <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-1 h-1 bg-white rounded-full"></span>}
          </button>
        </div>

        {/* CART DRAWER */}
        <CartDrawer
          isOpen={isCartOpen}
          cart={cart}
          products={products}
          totalItems={totalItems}
          totalPrice={totalPrice}
          onClose={() => setIsCartOpen(false)}
          onClear={() => setCart({})}
          onAddToCart={addToCart}
          onRemoveFromCart={removeFromCart}
          onCheckout={handleCheckout}
        />

        {toast && <Toast message={toast} />}
      </div>
    </div>
  );
}