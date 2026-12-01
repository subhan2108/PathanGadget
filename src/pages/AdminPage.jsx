import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import QRCode from 'react-qr-code'
import {
    adminGetProducts,
    adminCreateProduct,
    adminUpdateProduct,
    adminDeleteProduct,
    adminRenameCategory,
    adminRenameSubcategory,
    adminBulkUpdateSubcategory,
    adminBulkUpdateCategory,
    adminBulkUpdateCategoryAndSubcategory,
    adminGetOrders,
    adminGetOrderDetails,
    adminUpdateOrderStatus,
    adminAddTrackingStep,
    adminApprovePayment,
    adminDispatchOrder,
    adminMarkDelivered,
    adminUpdateOrderShipping,
    adminCancelOrder,
    adminDeleteOrder,
    adminUpdateFullOrder,
    adminGetHomepageSettings,
    adminSaveHeroSlides,
    adminSaveCategoryOrder,
    adminSaveFeaturedProducts,
    adminToggleProductFeatured
} from '../lib/adminService'
const ADMIN_PASSWORD = (import.meta.env.VITE_ADMIN_PASSWORD || 'admin123').trim()
import { useCategories } from '../hooks/useProducts'
import { syncMockDataToNeon } from '../lib/syncService'
import { compressImageFile, formatFileSize, getDataUrlSize } from '../lib/imageUtils'
import { formatImageUrl } from '../lib/productsService'
import './AdminPage.css'

export default function AdminPage() {
    // Password-only protection state (stored in env via VITE_ADMIN_PASSWORD)
    const [isAuthenticated, setIsAuthenticated] = useState(() => {
        try {
            return sessionStorage.getItem('smn_admin_auth') === 'true'
        } catch {
            return false
        }
    })
    const [passwordInput, setPasswordInput] = useState('')
    const [passwordError, setPasswordError] = useState('')
    const [showPassword, setShowPassword] = useState(false)

    const handlePasswordSubmit = (e) => {
        if (e) e.preventDefault()
        if (!passwordInput) {
            setPasswordError('Please enter the admin password.')
            return
        }
        if (passwordInput.trim() === ADMIN_PASSWORD) {
            try {
                sessionStorage.setItem('smn_admin_auth', 'true')
            } catch { }
            setIsAuthenticated(true)
            setPasswordError('')
        } else {
            setPasswordError('Incorrect admin password. Please try again.')
        }
    }

    const handleLockAdmin = () => {
        try {
            sessionStorage.removeItem('smn_admin_auth')
        } catch { }
        setIsAuthenticated(false)
        setPasswordInput('')
        setPasswordError('')
    }
    const { categories } = useCategories()
    const [tab, setTab] = useState('products')
    const [loading, setLoading] = useState(false)
    const [syncing, setSyncing] = useState(false)

    // Data states
    const [products, setProducts] = useState([])
    const [orders, setOrders] = useState([])
    const [adminSearch, setAdminSearch] = useState('')

    // Modals
    const [showProductModal, setShowProductModal] = useState(false)
    const [showOrderModal, setShowOrderModal] = useState(false)

    // Forms
    const [productForm, setProductForm] = useState({})
    const [editingProductId, setEditingProductId] = useState(null)
    const [selectedOrder, setSelectedOrder] = useState(null)
    const [trackingForm, setTrackingForm] = useState({ label: '', description: '', status: 'processing', is_current: true })

    // Courier Dispatch & In-Website Billing States
    const [dispatchModalOrder, setDispatchModalOrder] = useState(null)
    const [dispatchForm, setDispatchForm] = useState({ courier_name: 'DTDC', tracking_number: '' })
    const [orderFilter, setOrderFilter] = useState('all')
    const [orderSearchQuery, setOrderSearchQuery] = useState('')
    const [printLabelOrder, setPrintLabelOrder] = useState(null)
    const [billOrder, setBillOrder] = useState(null)
    const [billShippingCharge, setBillShippingCharge] = useState(0)
    const [savingShipping, setSavingShipping] = useState(false)
    const [editPortalOrder, setEditPortalOrder] = useState(null)
    const [savingEditPortal, setSavingEditPortal] = useState(false)
    const [taxInvoiceData, setTaxInvoiceData] = useState(null)

    // Image Upload States
    const [uploadingSlot, setUploadingSlot] = useState(null)
    const [bulkProgress, setBulkProgress] = useState(null)
    const [showUrlInputs, setShowUrlInputs] = useState({})

    // Homepage Showcase Customization State
    const [homepageSubTab, setHomepageSubTab] = useState('hero')
    const [heroSlides, setHeroSlides] = useState([])
    const [categoryOrder, setCategoryOrder] = useState([])
    const [featuredProductIds, setFeaturedProductIds] = useState([])
    const [savingHomepage, setSavingHomepage] = useState(false)
    const [homepageNotice, setHomepageNotice] = useState('')

    // Hero Slide Add/Edit Modal
    const [showSlideModal, setShowSlideModal] = useState(false)
    const [slideForm, setSlideForm] = useState({
        id: '',
        productId: '',
        title: '',
        image: '',
        accent: '#C99738',
        link: '/products',
        price: '',
        originalPrice: '',
        discount: '',
        rating: '4.9',
        reviews: '1,000+'
    })
    const [slideSearchQuery, setSlideSearchQuery] = useState('')
    const [editingSlideIndex, setEditingSlideIndex] = useState(null)

    // Featured Product Search
    const [featuredSearchQuery, setFeaturedSearchQuery] = useState('')
    const [showFeaturedDropdown, setShowFeaturedDropdown] = useState(false)

    const availableSubcategories = React.useMemo(() => {
        const catKey = (productForm?.category || '').toLowerCase().trim();
        const subs = new Set();
        products.forEach(p => {
            if (p.subcategory && (!catKey || (p.category && p.category.toLowerCase().trim() === catKey))) {
                subs.add(p.subcategory);
            }
        });
        if (subs.size === 0) {
            products.forEach(p => { if (p.subcategory) subs.add(p.subcategory); });
        }
        return Array.from(subs).sort();
    }, [products, productForm?.category]);

    const filteredAdminProducts = React.useMemo(() => {
        if (!adminSearch.trim()) return products;
        const term = adminSearch.toLowerCase().trim();
        return products.filter(p =>
            (p.name && p.name.toLowerCase().includes(term)) ||
            (p.category && p.category.toLowerCase().includes(term)) ||
            (p.subcategory && p.subcategory.toLowerCase().includes(term)) ||
            (p.sku && p.sku.toLowerCase().includes(term)) ||
            (p.brand && p.brand.toLowerCase().includes(term))
        );
    }, [products, adminSearch]);

    // Collections Section State
    const [selectedCollectionCategory, setSelectedCollectionCategory] = useState(null)
    const [selectedCollectionSubcategory, setSelectedCollectionSubcategory] = useState(null)
    const [collectionSearch, setCollectionSearch] = useState('')
    const [collectionProductSearch, setCollectionProductSearch] = useState('')
    const [openCategoryDropdown, setOpenCategoryDropdown] = useState({})
    const [quickCategorySelect, setQuickCategorySelect] = useState('')
    const [quickSubcategorySelect, setQuickSubcategorySelect] = useState('')

    const toggleCategoryDropdown = (catName) => {
        setOpenCategoryDropdown(prev => ({
            ...prev,
            [catName]: !prev[catName]
        }))
    }

    // Collections Tree: Organizes products into Categories -> Subcategories with product counts
    const collectionsTree = React.useMemo(() => {
        const catMap = {};
        products.forEach(p => {
            const cat = (p.category || 'Uncategorized').trim();
            const subcat = (p.subcategory || 'General').trim();
            if (!catMap[cat]) {
                catMap[cat] = {
                    category: cat,
                    count: 0,
                    subcategories: {},
                    sampleImage: p.image_url || null
                };
            }
            catMap[cat].count += 1;
            if (!catMap[cat].sampleImage && p.image_url) {
                catMap[cat].sampleImage = p.image_url;
            }
            if (!catMap[cat].subcategories[subcat]) {
                catMap[cat].subcategories[subcat] = 0;
            }
            catMap[cat].subcategories[subcat] += 1;
        });

        return Object.values(catMap).sort((a, b) => b.count - a.count).map(c => ({
            ...c,
            subcategoriesList: Object.entries(c.subcategories)
                .map(([name, count]) => ({ name, count }))
                .sort((a, b) => b.count - a.count)
        }));
    }, [products]);

    // Summary statistics for Collections header
    const collectionsStats = React.useMemo(() => {
        const totalCats = collectionsTree.length;
        let totalSubcats = 0;
        collectionsTree.forEach(c => {
            totalSubcats += c.subcategoriesList.length;
        });
        return { totalCats, totalSubcats, totalProducts: products.length };
    }, [collectionsTree, products.length]);

    // Filtered categories for the overview search
    const filteredCollectionsTree = React.useMemo(() => {
        if (!collectionSearch.trim()) return collectionsTree;
        const q = collectionSearch.toLowerCase().trim();
        return collectionsTree.filter(c => {
            if (c.category.toLowerCase().includes(q)) return true;
            return c.subcategoriesList.some(s => s.name.toLowerCase().includes(q));
        });
    }, [collectionsTree, collectionSearch]);

    // Products filtered by selected Category & Subcategory
    const collectionFilteredProducts = React.useMemo(() => {
        if (!selectedCollectionCategory && !selectedCollectionSubcategory) return [];
        return products.filter(p => {
            const pCat = (p.category || '').toLowerCase().trim();
            const pSub = (p.subcategory || '').toLowerCase().trim();
            const selCat = (selectedCollectionCategory || '').toLowerCase().trim();
            const selSub = (selectedCollectionSubcategory || '').toLowerCase().trim();

            if (selCat && pCat !== selCat) return false;
            if (selSub && selSub !== 'all' && pSub !== selSub) return false;

            if (!collectionProductSearch.trim()) return true;
            const q = collectionProductSearch.toLowerCase().trim();
            return (p.name && p.name.toLowerCase().includes(q)) ||
                (p.sku && p.sku.toLowerCase().includes(q)) ||
                (p.brand && p.brand.toLowerCase().includes(q));
        });
    }, [products, selectedCollectionCategory, selectedCollectionSubcategory, collectionProductSearch]);

    // Subcategories available for currently selected Category in product view
    const currentCategorySubcategories = React.useMemo(() => {
        if (!selectedCollectionCategory) return [];
        const found = collectionsTree.find(c => c.category.toLowerCase() === selectedCollectionCategory.toLowerCase());
        return found ? found.subcategoriesList : [];
    }, [collectionsTree, selectedCollectionCategory]);

    // All unique subcategories across entire product catalog for autocomplete
    const allUniqueSubcategories = React.useMemo(() => {
        const subs = new Set();
        products.forEach(p => {
            if (p.subcategory && p.subcategory.trim()) subs.add(p.subcategory.trim());
        });
        return Array.from(subs).sort();
    }, [products]);

    // Rename Category / Subcategory Modal State
    const [renameModal, setRenameModal] = useState({
        open: false,
        type: 'category', // 'category' or 'subcategory'
        category: '',     // parent category if type === 'subcategory'
        oldName: '',      // current name
        newName: '',      // target name
        count: 0          // affected products count
    });

    const handleRenameSubmit = async (e) => {
        if (e) e.preventDefault();
        const { type, category, oldName, newName } = renameModal;
        const trimmedNew = (newName || '').trim();
        if (!trimmedNew) {
            alert('Please enter a valid name.');
            return;
        }
        if (trimmedNew === oldName.trim()) {
            setRenameModal({ open: false, type: 'category', category: '', oldName: '', newName: '', count: 0 });
            return;
        }

        try {
            setLoading(true);
            if (type === 'category') {
                const res = await adminRenameCategory(oldName, trimmedNew);
                alert(`Successfully renamed category "${oldName}" to "${trimmedNew}" across ${res.count} products!`);
                if (selectedCollectionCategory === oldName) {
                    setSelectedCollectionCategory(trimmedNew);
                }
            } else {
                const res = await adminRenameSubcategory(category, oldName, trimmedNew);
                alert(`Successfully renamed subcategory "${oldName}" to "${trimmedNew}" across ${res.count} products!`);
                if (selectedCollectionSubcategory === oldName) {
                    setSelectedCollectionSubcategory(trimmedNew);
                }
            }
            setRenameModal({ open: false, type: 'category', category: '', oldName: '', newName: '', count: 0 });
            await loadProducts();
        } catch (err) {
            alert('Failed to rename: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    // Bulk selection state for assigning subcategories to multiple products
    const [selectedProductIds, setSelectedProductIds] = useState(new Set());
    const [bulkFilterCategory, setBulkFilterCategory] = useState('');
    const [bulkFilterSubcategory, setBulkFilterSubcategory] = useState('');
    const [bulkFilterSearch, setBulkFilterSearch] = useState('');

    const bulkFilteredProducts = React.useMemo(() => {
        return products.filter(p => {
            if (bulkFilterCategory && (p.category || '').toLowerCase().trim() !== bulkFilterCategory.toLowerCase().trim()) {
                return false;
            }
            if (bulkFilterSubcategory && (p.subcategory || '').toLowerCase().trim() !== bulkFilterSubcategory.toLowerCase().trim()) {
                return false;
            }
            if (bulkFilterSearch.trim()) {
                const q = bulkFilterSearch.toLowerCase().trim();
                const matchName = p.name && p.name.toLowerCase().includes(q);
                const matchSku = p.sku && p.sku.toLowerCase().includes(q);
                const matchBrand = p.brand && p.brand.toLowerCase().includes(q);
                if (!matchName && !matchSku && !matchBrand) return false;
            }
            return true;
        });
    }, [products, bulkFilterCategory, bulkFilterSubcategory, bulkFilterSearch]);
    const [bulkCategoryInput, setBulkCategoryInput] = useState('');
    const [bulkSubcategoryInput, setBulkSubcategoryInput] = useState('');
    const [bulkLoading, setBulkLoading] = useState(false);

    // All unique categories across entire product catalog for autocomplete
    const allUniqueCategories = React.useMemo(() => {
        const cats = new Set();
        products.forEach(p => {
            if (p.category && p.category.trim()) cats.add(p.category.trim());
        });
        return Array.from(cats).sort();
    }, [products]);

    const toggleSelectProduct = (id) => {
        setSelectedProductIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleSelectAllProducts = (productsList) => {
        const visibleIds = productsList.map(p => p.id);
        const allAlreadySelected = visibleIds.length > 0 && visibleIds.every(id => selectedProductIds.has(id));
        setSelectedProductIds(prev => {
            const next = new Set(prev);
            if (allAlreadySelected) {
                visibleIds.forEach(id => next.delete(id));
            } else {
                visibleIds.forEach(id => next.add(id));
            }
            return next;
        });
    };

    const handleApplyBulkChanges = async () => {
        if (selectedProductIds.size === 0) return;
        const targetCat = bulkCategoryInput.trim();
        const targetSub = bulkSubcategoryInput.trim();

        if (!targetCat && !targetSub) {
            alert('Please select or enter a Category or Subcategory to assign.');
            return;
        }

        const changesList = [];
        if (targetCat) changesList.push(`Category -> "${targetCat}"`);
        if (targetSub) changesList.push(`Subcategory -> "${targetSub}"`);
        const confirmMsg = `Are you sure you want to assign ${changesList.join(' and ')} to all ${selectedProductIds.size} selected products?`;

        if (!window.confirm(confirmMsg)) return;

        try {
            setBulkLoading(true);
            const res = await adminBulkUpdateCategoryAndSubcategory(Array.from(selectedProductIds), {
                category: targetCat || undefined,
                subcategory: targetSub || undefined
            });
            alert(`Successfully updated ${res.count} products!`);
            setSelectedProductIds(new Set());
            setBulkCategoryInput('');
            setBulkSubcategoryInput('');
            await loadProducts();
        } catch (err) {
            alert('Failed to update products: ' + err.message);
        } finally {
            setBulkLoading(false);
        }
    };
    const handleApplyBulkSubcategory = handleApplyBulkChanges;

    // Lock background scroll when modal is open so it stays locked to current viewport
    useEffect(() => {
        if (showProductModal || showOrderModal || renameModal.open) {
            const originalOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
            return () => {
                document.body.style.overflow = originalOverflow;
            };
        }
    }, [showProductModal, showOrderModal, renameModal.open]);

    const handleSingleImageUpload = async (slotKey, e) => {
        const file = e.target.files?.[0]
        if (!file) return
        try {
            setUploadingSlot(slotKey)
            const compressed = await compressImageFile(file, 1200, 1200, 0.82)
            setProductForm(prev => ({ ...prev, [slotKey]: compressed }))
        } catch (err) {
            alert('Failed to process image: ' + err.message)
        } finally {
            setUploadingSlot(null)
            e.target.value = ''
        }
    }

    // Robust image error recovery handler (auto fallback to wsrv.nl CDN proxy, then placeholder)
    const handleAdminImgError = (e) => {
        const target = e.currentTarget;
        const currentSrc = target.src || '';
        if (currentSrc && !currentSrc.includes('wsrv.nl') && !currentSrc.includes('placeholder-key.svg')) {
            const rawUrl = currentSrc.replace(/^https?:\/\/i[0-9]\.wp\.com\//, 'https://');
            target.src = `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&w=120&h=120&fit=contain`;
        } else {
            target.onerror = null;
            target.src = '/placeholder-key.svg';
        }
    };

    const handleBulkImageUpload = async (e) => {
        const files = Array.from(e.target.files || []).slice(0, 6)
        if (files.length === 0) return
        try {
            setUploadingSlot('bulk')
            const slotKeys = ['image_url', 'image2', 'image3', 'image4', 'image5', 'image6']
            const updated = { ...productForm }

            for (let i = 0; i < files.length && i < slotKeys.length; i++) {
                setBulkProgress(`Optimizing ${i + 1} of ${files.length} from gallery...`)
                const compressed = await compressImageFile(files[i], 1200, 1200, 0.82)
                updated[slotKeys[i]] = compressed
            }

            setProductForm(updated)
        } catch (err) {
            alert('Bulk upload error: ' + err.message)
        } finally {
            setUploadingSlot(null)
            setBulkProgress(null)
            e.target.value = ''
        }
    }

    const handleRemoveSlotImage = (slotKey) => {
        setProductForm(prev => ({ ...prev, [slotKey]: '' }))
    }

    const toggleUrlInput = (slotKey) => {
        setShowUrlInputs(prev => ({ ...prev, [slotKey]: !prev[slotKey] }))
    }

    useEffect(() => {
        if (!isAuthenticated) return
        if (tab === 'products' || tab === 'collections' || tab === 'bulk' || tab === 'homepage') loadProducts()
        if (tab === 'orders') loadOrders()
        if (tab === 'homepage') loadHomepageSettings()
    }, [tab, isAuthenticated])

    const loadHomepageSettings = async () => {
        try {
            const data = await adminGetHomepageSettings()
            if (data) {
                setHeroSlides(data.hero_slides || [])
                setFeaturedProductIds(data.featured_product_ids || [])
                if (Array.isArray(data.category_order) && data.category_order.length > 0) {
                    setCategoryOrder(data.category_order)
                } else if (categories && categories.length > 0) {
                    setCategoryOrder(categories.map(c => c.id || c.name))
                }
            }
        } catch (err) {
            console.error('Failed to load homepage settings:', err)
        }
    }

    useEffect(() => {
        if (categories && categories.length > 0 && categoryOrder.length === 0) {
            setCategoryOrder(categories.map(c => c.id || c.name))
        }
    }, [categories, categoryOrder.length])

    // --- Homepage Showcase Handlers ---
    const handleMoveHeroSlide = (index, direction) => {
        const next = [...heroSlides]
        const targetIndex = direction === 'up' ? index - 1 : index + 1
        if (targetIndex < 0 || targetIndex >= next.length) return
        const temp = next[index]
        next[index] = next[targetIndex]
        next[targetIndex] = temp
        setHeroSlides(next)
    }

    const handleRemoveHeroSlide = (index) => {
        if (!window.confirm('Are you sure you want to remove this slide from the hero carousel?')) return
        setHeroSlides(prev => prev.filter((_, i) => i !== index))
    }

    const openAddSlideModal = () => {
        setEditingSlideIndex(null)
        setSlideForm({
            id: `slide-${Date.now()}`,
            productId: '',
            title: '',
            image: '',
            accent: '#C99738',
            link: '/products',
            price: '',
            originalPrice: '',
            discount: '',
            rating: '4.9',
            reviews: '1,000+'
        })
        setSlideSearchQuery('')
        setShowSlideModal(true)
    }

    const openEditSlideModal = (slide, index) => {
        setEditingSlideIndex(index)
        setSlideForm({ ...slide })
        setSlideSearchQuery('')
        setShowSlideModal(true)
    }

    const handleSelectProductForSlide = (product) => {
        const disc = product.original_price && product.original_price > product.price
            ? `${Math.round(((product.original_price - product.price) / product.original_price) * 100)}% OFF`
            : ''
        setSlideForm(prev => ({
            ...prev,
            productId: product.id,
            title: prev.title || product.name,
            image: product.image_url,
            price: `₹${product.price}`,
            originalPrice: product.original_price ? `₹${product.original_price}` : '',
            discount: disc,
            link: `/products?category=${encodeURIComponent(product.category || '')}`
        }))
        setSlideSearchQuery('')
    }

    const handleSaveSlideForm = (e) => {
        if (e) e.preventDefault()
        if (!slideForm.title.trim()) {
            alert('Please provide a slide title/headline.')
            return
        }
        if (!slideForm.image.trim()) {
            alert('Please provide a slide image URL or select a product.')
            return
        }
        const updated = [...heroSlides]
        if (editingSlideIndex !== null) {
            updated[editingSlideIndex] = { ...slideForm }
        } else {
            updated.push({ ...slideForm, id: slideForm.id || `slide-${Date.now()}` })
        }
        setHeroSlides(updated)
        setShowSlideModal(false)
    }

    const handleSaveAllHeroSlides = async () => {
        setSavingHomepage(true)
        try {
            await adminSaveHeroSlides(heroSlides)
            try {
                localStorage.setItem('smn_hero_slides', JSON.stringify(heroSlides))
            } catch (e) { }
            setHomepageNotice('Hero Carousel slides saved successfully!')
            setTimeout(() => setHomepageNotice(''), 4000)
        } catch (err) {
            alert('Failed to save hero slides: ' + err.message)
        } finally {
            setSavingHomepage(false)
        }
    }

    // --- Collections Order Handlers ---
    const handleMoveCategory = (index, direction) => {
        const next = [...categoryOrder]
        const targetIndex = direction === 'up' ? index - 1 : index + 1
        if (targetIndex < 0 || targetIndex >= next.length) return
        const temp = next[index]
        next[index] = next[targetIndex]
        next[targetIndex] = temp
        setCategoryOrder(next)
    }

    const handleMoveCategoryToTop = (index) => {
        if (index === 0) return
        const next = [...categoryOrder]
        const [item] = next.splice(index, 1)
        next.unshift(item)
        setCategoryOrder(next)
    }

    const handleMoveCategoryToBottom = (index) => {
        if (index === categoryOrder.length - 1) return
        const next = [...categoryOrder]
        const [item] = next.splice(index, 1)
        next.push(item)
        setCategoryOrder(next)
    }

    const handleResetCategoryOrder = () => {
        if (!window.confirm('Reset categories back to alphabetical order?')) return
        const alpha = [...categoryOrder].sort((a, b) => a.localeCompare(b))
        setCategoryOrder(alpha)
    }

    const handleSaveCategoryOrder = async () => {
        setSavingHomepage(true)
        try {
            await adminSaveCategoryOrder(categoryOrder)
            setHomepageNotice('Category & Collection display order saved successfully!')
            setTimeout(() => setHomepageNotice(''), 4000)
        } catch (err) {
            alert('Failed to save category order: ' + err.message)
        } finally {
            setSavingHomepage(false)
        }
    }

    // --- Featured Products Handlers ---
    const handleAddFeaturedProduct = (product) => {
        if (featuredProductIds.includes(product.id)) {
            alert('This product is already in the Featured Showcase!')
            return
        }
        setFeaturedProductIds(prev => [product.id, ...prev])
        setFeaturedSearchQuery('')
        setShowFeaturedDropdown(false)
    }

    const handleRemoveFeaturedProduct = (productId) => {
        setFeaturedProductIds(prev => prev.filter(id => id !== productId))
    }

    const handleMoveFeaturedProduct = (index, direction) => {
        const next = [...featuredProductIds]
        const targetIndex = direction === 'up' ? index - 1 : index + 1
        if (targetIndex < 0 || targetIndex >= next.length) return
        const temp = next[index]
        next[index] = next[targetIndex]
        next[targetIndex] = temp
        setFeaturedProductIds(next)
    }

    const handleSaveFeaturedProducts = async () => {
        setSavingHomepage(true)
        try {
            await adminSaveFeaturedProducts(featuredProductIds)
            try {
                localStorage.setItem('smn_featured_product_ids', JSON.stringify(featuredProductIds))
            } catch (e) { }
            setProducts(prev => prev.map(p => ({
                ...p,
                is_featured: featuredProductIds.includes(p.id)
            })))
            setHomepageNotice('Featured Products showcase saved successfully!')
            setTimeout(() => setHomepageNotice(''), 4000)
        } catch (err) {
            alert('Failed to save featured products: ' + err.message)
        } finally {
            setSavingHomepage(false)
        }
    }

    const handleToggleProductFeatured = async (productId, isFeatured) => {
        try {
            await adminToggleProductFeatured(productId, isFeatured)
            setProducts(prev => prev.map(p => p.id === productId ? { ...p, is_featured: isFeatured } : p))
            const nextList = isFeatured
                ? (featuredProductIds.includes(productId) ? featuredProductIds : [productId, ...featuredProductIds])
                : featuredProductIds.filter(id => id !== productId)
            setFeaturedProductIds(nextList)
            try {
                localStorage.setItem('smn_featured_product_ids', JSON.stringify(nextList))
            } catch (e) { }
        } catch (err) {
            alert('Failed to toggle featured status: ' + err.message)
        }
    }

    const loadProducts = async () => {
        setLoading(true)
        try {
            const data = await adminGetProducts()
            setProducts(data || [])
        } catch (err) { alert(err.message) }
        setLoading(false)
    }

    const loadOrders = async () => {
        setLoading(true)
        try {
            const data = await adminGetOrders()
            setOrders(data || [])
        } catch (err) { alert(err.message) }
        setLoading(false)
    }

    const handleSyncMockData = async () => {
        if (!window.confirm('Sync and populate all products, orders, and tracking data from mockData.js into Neon PostgreSQL?')) return
        setSyncing(true)
        try {
            const res = await syncMockDataToNeon()
            if (res.success) {
                alert('Database synchronized successfully with all products, orders, and tracking milestones!')
                loadProducts()
                loadOrders()
            } else {
                alert('Sync failed: ' + res.error)
            }
        } catch (err) {
            alert('Sync error: ' + err.message)
        } finally {
            setSyncing(false)
        }
    }

    const handleAutoGenerateSku = () => {
        const cat = (productForm.category || 'GEN').substring(0, 3).toUpperCase();
        const rand = Math.floor(1000 + Math.random() * 9000);
        setProductForm(prev => ({ ...prev, sku: `SMN-${cat}-${rand}` }));
    };

    /* ── Product Functions ── */

    const openProductModal = (prod = null, defaultCategory = '', defaultSubcategory = '') => {
        setEditingProductId(prod ? prod.id : null)

        const detailsObj = prod?.details || {};
        const existingSpecs = (detailsObj.specifications && Object.keys(detailsObj.specifications).length > 0)
            ? detailsObj.specifications
            : (detailsObj.specs && Object.keys(detailsObj.specs).length > 0
                ? detailsObj.specs
                : (prod?.specs || {}));

        let existingExtraImages = [];
        if (Array.isArray(detailsObj.extraImages)) {
            existingExtraImages = detailsObj.extraImages;
        } else if (typeof detailsObj.extraImages === 'string') {
            const trimmed = detailsObj.extraImages.trim();
            if (trimmed.startsWith('[')) {
                try { existingExtraImages = JSON.parse(trimmed); } catch (e) { existingExtraImages = []; }
            } else if (trimmed.startsWith('data:image/')) {
                existingExtraImages = [trimmed];
            } else {
                existingExtraImages = trimmed.split(/[\n,]+/).map(u => u.trim()).filter(Boolean);
            }
        }

        const existingSku = prod?.sku || detailsObj.sku || (prod?.id ? `SMN-${(prod.category || 'GEN').substring(0, 3).toUpperCase()}-${String(prod.id).padStart(4, '0')}` : '');

        setProductForm(prod ? {
            ...prod,
            sku: existingSku,
            subcategory: prod.subcategory || detailsObj.subcategory || defaultSubcategory || '',
            in_stock: prod.in_stock !== false,
            colors: prod.colors?.join(', ') || '',
            image_url: prod.image_url || prod.image || '',
            image2: existingExtraImages[0] || '',
            image3: existingExtraImages[1] || '',
            image4: existingExtraImages[2] || '',
            image5: existingExtraImages[3] || '',
            image6: existingExtraImages[4] || '',
            highlights: (detailsObj.highlights || prod?.highlights || []).join('\n'),
            specifications: Object.entries(existingSpecs).filter(([k]) => k.toUpperCase() !== 'SKU').map(([k, v]) => `${k}: ${v}`).join('\n'),
            whyChooseUs: (detailsObj.whyChooseUs || []).join('\n'),
            buy2Discount: detailsObj.discounts?.buy2 || 0,
            buy3Discount: detailsObj.discounts?.buy3 || 0,
            hasOffer: detailsObj.hasOffer !== false // default to true
        } : {
            name: '', sku: '', price: 0, original_price: 0,
            category: defaultCategory || 'Key Cover',
            subcategory: defaultSubcategory || '',
            brand: '',
            description: '', image_url: '', badge: '', in_stock: true,
            rating: 0, review_count: 0, colors: '',
            image2: '', image3: '', image4: '', image5: '', image6: '',
            highlights: '', specifications: '', whyChooseUs: '',
            buy2Discount: 0, buy3Discount: 0, hasOffer: true
        })
        setShowProductModal(true)
    }

    const handleProductSubmit = async (e) => {
        e.preventDefault()
        try {
            const {
                image2, image3, image4, image5, image6,
                highlights, specifications, whyChooseUs,
                buy2Discount, buy3Discount, hasOffer,
                ...restForm
            } = productForm;

            // Parse specifications (Key: Value)
            const specsObj = {};
            if (specifications) {
                specifications.split('\n').forEach(line => {
                    const idx = line.indexOf(':');
                    if (idx > -1) {
                        const k = line.slice(0, idx).trim();
                        const v = line.slice(idx + 1).trim();
                        if (k) specsObj[k] = v;
                    }
                });
            }

            // Determine final SKU
            const finalSku = (restForm.sku && restForm.sku.trim()) || `SMN-${(restForm.category || 'GEN').substring(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;

            // Collect all extra gallery images (Slots 2-6)
            const extraList = [image2, image3, image4, image5, image6]
                .map(u => typeof u === 'string' ? u.trim() : '')
                .filter(u => Boolean(u) && u !== restForm.image_url);

            const parsedDetails = {
                sku: finalSku,
                extraImages: extraList,
                highlights: highlights ? highlights.split('\n').map(u => u.trim()).filter(Boolean) : [],
                specifications: { SKU: finalSku, ...specsObj },
                specs: { SKU: finalSku, ...specsObj },
                whyChooseUs: whyChooseUs ? whyChooseUs.split('\n').map(u => u.trim()).filter(Boolean) : [],
                hasOffer: hasOffer !== false, // explicitly save boolean
                discounts: {
                    buy2: Number(buy2Discount) || 0,
                    buy3: Number(buy3Discount) || 0
                }
            };

            const inStockVal = restForm.in_stock !== false;

            const formattedForm = {
                ...restForm,
                sku: finalSku,
                stock_quantity: inStockVal ? 9999 : 0,
                in_stock: inStockVal,
                colors: restForm.colors ? restForm.colors.split(',').map(c => c.trim()).filter(Boolean) : [],
                details: parsedDetails,
            };

            if (editingProductId) {
                await adminUpdateProduct(editingProductId, formattedForm)
            } else {
                await adminCreateProduct(formattedForm)
            }
            setShowProductModal(false)
            loadProducts()
        } catch (err) {
            alert('Failed to save product: ' + err.message)
        }
    }

    const handleDeleteProduct = async (id) => {
        if (!window.confirm('Are you sure you want to delete this product?')) return
        try {
            await adminDeleteProduct(id)
            loadProducts()
        } catch (err) {
            alert('Failed to delete product: ' + err.message)
        }
    }

    /* ── Order Functions ── */

    const openOrderModal = async (id) => {
        try {
            const data = await adminGetOrderDetails(id)
            setSelectedOrder(data)
            setShowOrderModal(true)
        } catch (err) {
            alert(err.message)
        }
    }

    const handleUpdateOrderStatus = async (e) => {
        const status = e.target.value
        try {
            await adminUpdateOrderStatus(selectedOrder.id, status)
            setSelectedOrder({ ...selectedOrder, status })
            loadOrders() // refresh list in background
        } catch (err) { alert(err.message) }
    }

    const handleTrackingSubmit = async (e) => {
        e.preventDefault()
        try {
            await adminAddTrackingStep({
                order_id: selectedOrder.id,
                ...trackingForm
            })
            // Refresh order
            const refreshed = await adminGetOrderDetails(selectedOrder.id)
            setSelectedOrder(refreshed)
            setTrackingForm({ label: '', description: '', status: 'processing', is_current: true })
        } catch (err) {
            alert('Failed to add tracking: ' + err.message)
        }
    }

    const handleApprovePayment = async (orderId) => {
        try {
            await adminApprovePayment(orderId)
            alert('✅ Payment Approved! Order moved to Processing & Packing.')
            loadOrders()
            if (selectedOrder && selectedOrder.id === orderId) {
                const refreshed = await adminGetOrderDetails(orderId)
                setSelectedOrder(refreshed)
            }
        } catch (err) {
            alert('Failed to approve payment: ' + err.message)
        }
    }

    const handleCancelOrder = async (order) => {
        if (!order) return;
        const confirmCancel = window.confirm(`Are you sure you want to REJECT / CANCEL Order #${order.order_number}?`);
        if (!confirmCancel) return;
        const reason = window.prompt('Enter reason for cancellation / rejection (optional):', 'Order cancelled / rejected by admin') || 'Order cancelled / rejected by admin';

        try {
            await adminCancelOrder(order.id, reason);
            setOrders(prev => prev.map(o => o.id === order.id ? { ...o, status: 'cancelled' } : o));
            if (selectedOrder && selectedOrder.id === order.id) {
                setSelectedOrder(prev => ({ ...prev, status: 'cancelled' }));
            }
            if (billOrder && billOrder.id === order.id) {
                setBillOrder(prev => ({ ...prev, status: 'cancelled' }));
            }
            if (printLabelOrder && printLabelOrder.id === order.id) {
                setPrintLabelOrder(prev => ({ ...prev, status: 'cancelled' }));
            }
            if (editPortalOrder && editPortalOrder.id === order.id) {
                setEditPortalOrder(prev => ({ ...prev, status: 'cancelled' }));
            }
            alert(`❌ Order #${order.order_number} has been rejected / cancelled.`);
        } catch (err) {
            alert('Failed to cancel order: ' + err.message);
        }
    };

    const handleDeleteOrder = async (order) => {
        if (!order) return;
        const confirmDel = window.confirm(`⚠️ PERMANENT DELETION: Are you sure you want to permanently delete Order #${order.order_number}?\n\nThis will completely delete the order, all its items, and tracking history from the database.\nThis action CANNOT be undone!`);
        if (!confirmDel) return;

        try {
            await adminDeleteOrder(order.id);
            setOrders(prev => prev.filter(o => o.id !== order.id));
            if (selectedOrder && selectedOrder.id === order.id) {
                setSelectedOrder(null);
                setShowOrderModal(false);
            }
            if (billOrder && billOrder.id === order.id) {
                setBillOrder(null);
            }
            if (printLabelOrder && printLabelOrder.id === order.id) {
                setPrintLabelOrder(null);
            }
            if (editPortalOrder && editPortalOrder.id === order.id) {
                setEditPortalOrder(null);
            }
            alert(`🗑️ Order #${order.order_number} has been permanently deleted.`);
        } catch (err) {
            alert('Failed to delete order: ' + err.message);
        }
    };

    const openPrintLabelModal = async (order) => {
        let full = order;
        try {
            if (!order.order_items || order.order_items.length === 0) {
                full = await adminGetOrderDetails(order.id) || order;
            }
        } catch {
            full = order;
        }

        const ship = typeof full.shipping_address === 'string' ? JSON.parse(full.shipping_address) : (full.shipping_address || {});
        const recipientName = full.customer_shop_name || ship.shopName || ship.name || `${ship.firstName || ''} ${ship.lastName || ''}`.trim() || 'Customer';
        const contactPerson = ship.firstName ? `${ship.firstName} ${ship.lastName || ''}`.trim() : '';
        const phone = full.customer_phone || ship.phone || '';
        const address = full.customer_address || ship.address || '';
        const city = full.customer_city || ship.city || '';
        const state = full.customer_state || ship.state || '';
        const pincode = full.customer_pincode || ship.pincode || '';

        setPrintLabelOrder({
            ...full,
            recipient_name: recipientName,
            contact_person: contactPerson,
            phone: phone,
            address: address,
            city: city,
            state: state,
            pincode: pincode,
            courier_name: full.courier_name || 'DTDC',
            tracking_number: full.tracking_number || '',
            sender_name: 'S.N.T',
            sender_address: 'Amanpuri B-54, Nangloi, New Delhi - 110041',
            sender_phone: '+91 81787 68308'
        });
    };

    const handleSaveShippingLabel = async () => {
        if (!printLabelOrder) return;
        setSavingLabelOrder(true);
        try {
            const updatePayload = {
                customer_shop_name: printLabelOrder.recipient_name,
                contact_person: printLabelOrder.contact_person,
                customer_phone: printLabelOrder.phone,
                customer_address: printLabelOrder.address,
                customer_city: printLabelOrder.city,
                customer_state: printLabelOrder.state,
                customer_pincode: printLabelOrder.pincode,
                courier_name: printLabelOrder.courier_name,
                tracking_number: printLabelOrder.tracking_number
            };

            const res = await adminUpdateFullOrder(printLabelOrder.id, updatePayload);
            if (res.success) {
                setOrders(prev => prev.map(o => {
                    if (o.id === printLabelOrder.id) {
                        return {
                            ...o,
                            customer_shop_name: printLabelOrder.recipient_name,
                            customer_phone: printLabelOrder.phone,
                            customer_address: printLabelOrder.address,
                            customer_city: printLabelOrder.city,
                            customer_state: printLabelOrder.state,
                            customer_pincode: printLabelOrder.pincode,
                            courier_name: printLabelOrder.courier_name,
                            tracking_number: printLabelOrder.tracking_number
                        };
                    }
                    return o;
                }));
                if (selectedOrder && selectedOrder.id === printLabelOrder.id) {
                    setSelectedOrder(prev => ({
                        ...prev,
                        customer_shop_name: printLabelOrder.recipient_name,
                        customer_phone: printLabelOrder.phone,
                        customer_address: printLabelOrder.address,
                        customer_city: printLabelOrder.city,
                        customer_state: printLabelOrder.state,
                        customer_pincode: printLabelOrder.pincode,
                        courier_name: printLabelOrder.courier_name,
                        tracking_number: printLabelOrder.tracking_number
                    }));
                }
                alert(`✅ Shipping label details saved for Order #${printLabelOrder.order_number}!`);
            }
        } catch (err) {
            alert('Failed to save shipping label details: ' + err.message);
        } finally {
            setSavingLabelOrder(false);
        }
    };

    const handlePrintShippingLabel = () => {
        const labelElem = document.getElementById('printable-shipping-label');
        if (!labelElem) {
            window.print();
            return;
        }

        const clone = labelElem.cloneNode(true);
        const origInputs = labelElem.querySelectorAll('input, textarea, select');
        const cloneInputs = clone.querySelectorAll('input, textarea, select');
        origInputs.forEach((orig, idx) => {
            const val = orig.value || '';
            const cloneEl = cloneInputs[idx];
            if (!cloneEl) return;

            const isTextarea = orig.tagName.toLowerCase() === 'textarea';
            const rep = document.createElement(isTextarea ? 'div' : 'span');
            rep.textContent = val;
            rep.style.fontFamily = orig.style.fontFamily || 'inherit';
            rep.style.fontSize = orig.style.fontSize || 'inherit';
            rep.style.fontWeight = orig.style.fontWeight || 'inherit';
            rep.style.color = '#000000';
            rep.style.textAlign = orig.style.textAlign || 'left';
            if (isTextarea) {
                rep.style.whiteSpace = 'pre-wrap';
                rep.style.lineHeight = '1.35';
            }
            cloneEl.parentNode.replaceChild(rep, cloneEl);
        });

        clone.querySelectorAll('.no-print').forEach(el => el.remove());

        // Print via an isolated hidden iframe so ONLY the label document is sent to the printer (strictly 1 page)
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);

        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Shipping_Label_${printLabelOrder?.order_number || 'Parcel'}</title>
                <style>
                    @page {
                        size: auto;
                        margin: 6mm;
                    }
                    * {
                        box-sizing: border-box;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background: #FFFFFF;
                        font-family: Arial, sans-serif;
                    }
                    .shipping-label-printable {
                        width: 100% !important;
                        max-width: 440px !important;
                        margin: 0 auto !important;
                        box-shadow: none !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                    .no-print {
                        display: none !important;
                    }
                </style>
            </head>
            <body>
                ${clone.outerHTML}
            </body>
            </html>
        `);
        doc.close();

        setTimeout(() => {
            try {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
            } catch (err) {
                console.error('Iframe print error:', err);
                window.print();
            } finally {
                setTimeout(() => {
                    if (document.body.contains(iframe)) {
                        document.body.removeChild(iframe);
                    }
                }, 1000);
            }
        }, 200);
    };

    const openDispatchModal = (order) => {
        setDispatchModalOrder(order)
        setDispatchForm({
            courier_name: order.courier_name || 'DTDC',
            tracking_number: order.tracking_number || ''
        })
    }

    const handleSaveDispatch = async (e) => {
        if (e) e.preventDefault()
        if (!dispatchModalOrder) return
        if (!dispatchForm.tracking_number.trim()) {
            alert('Please enter a tracking / consignment number.')
            return
        }
        try {
            await adminDispatchOrder(dispatchModalOrder.id, dispatchForm)
            alert(`✅ Order #${dispatchModalOrder.order_number} marked as Dispatched via ${dispatchForm.courier_name}! Tracking number saved.`)
            setDispatchModalOrder(null)
            loadOrders()
            if (selectedOrder && selectedOrder.id === dispatchModalOrder.id) {
                const refreshed = await adminGetOrderDetails(dispatchModalOrder.id)
                setSelectedOrder(refreshed)
            }
        } catch (err) {
            alert('Failed to dispatch order: ' + err.message)
        }
    }

    const handleMarkDelivered = async (orderId) => {
        if (!window.confirm('Mark this order as Delivered?')) return
        try {
            await adminMarkDelivered(orderId)
            alert('✅ Order marked as Delivered!')
            loadOrders()
            if (selectedOrder && selectedOrder.id === orderId) {
                const refreshed = await adminGetOrderDetails(orderId)
                setSelectedOrder(refreshed)
            }
        } catch (err) {
            alert('Failed to mark delivered: ' + err.message)
        }
    }

    const numberToIndianWords = (num) => {
        if (!num || isNaN(num) || num <= 0) return 'Zero Rupees Only'
        const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen ']
        const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

        const inWords = (n) => {
            let str = ''
            if (n > 99) {
                str += a[Math.floor(n / 100)] + 'Hundred '
                n %= 100
            }
            if (n > 19) {
                str += b[Math.floor(n / 10)] + ' ' + a[n % 10]
            } else if (n > 0) {
                str += a[n]
            }
            return str
        }

        let n = Math.floor(num)
        let output = ''
        const crore = Math.floor(n / 10000000)
        n %= 10000000
        const lakh = Math.floor(n / 100000)
        n %= 100000
        const thousand = Math.floor(n / 1000)
        n %= 1000
        const remainder = n

        if (crore > 0) output += inWords(crore) + 'Crore '
        if (lakh > 0) output += inWords(lakh) + 'Lakh '
        if (thousand > 0) output += inWords(thousand) + 'Thousand '
        if (remainder > 0) output += inWords(remainder)

        return output.trim() + ' Rupees Only'
    }

    const calculateTaxInvoiceTotals = (data) => {
        if (!data) return { itemsWithTax: [], hsnGroups: [], totalQty: 0, totalTaxable: 0, totalCgst: 0, totalSgst: 0, shippingCharge: 0, grandTotal: 0 };

        let totalQty = 0;
        let totalTaxable = 0;
        let totalCgst = 0;
        let totalSgst = 0;

        const itemsWithTax = (data.items || []).map((it, idx) => {
            const qty = Math.max(0, Number(it.qty) || 0);
            const price = Math.max(0, Number(it.price) || 0);
            const taxable = Math.round(qty * price * 100) / 100;
            const cgstRate = Math.max(0, Number(it.cgst_rate) || 0);
            const sgstRate = Math.max(0, Number(it.sgst_rate) || 0);
            const cgstAmt = Math.round(((taxable * cgstRate) / 100) * 100) / 100;
            const sgstAmt = Math.round(((taxable * sgstRate) / 100) * 100) / 100;
            const lineTotal = Math.round((taxable + cgstAmt + sgstAmt) * 100) / 100;

            totalQty += qty;
            totalTaxable += taxable;
            totalCgst += cgstAmt;
            totalSgst += sgstAmt;

            return {
                ...it,
                taxable,
                cgstAmt,
                sgstAmt,
                lineTotal
            };
        });

        const shippingCharge = Math.max(0, Number(data.shipping_charge) || 0);
        const grandTotal = Math.round((totalTaxable + totalCgst + totalSgst + shippingCharge) * 100) / 100;

        const hsnMap = {};
        itemsWithTax.forEach(it => {
            const hsn = (it.hsn || '8301').trim();
            const totalTaxRate = (Number(it.cgst_rate) || 0) + (Number(it.sgst_rate) || 0);
            const key = `${hsn}_${totalTaxRate}`;
            if (!hsnMap[key]) {
                hsnMap[key] = {
                    hsn: hsn,
                    taxRate: `${totalTaxRate}%`,
                    taxableAmt: 0,
                    cgstAmt: 0,
                    sgstAmt: 0,
                    totalTax: 0
                };
            }
            hsnMap[key].taxableAmt += it.taxable;
            hsnMap[key].cgstAmt += it.cgstAmt;
            hsnMap[key].sgstAmt += it.sgstAmt;
            hsnMap[key].totalTax += (it.cgstAmt + it.sgstAmt);
        });

        const hsnGroups = Object.values(hsnMap);

        return {
            itemsWithTax,
            hsnGroups,
            totalQty,
            totalTaxable,
            totalCgst,
            totalSgst,
            shippingCharge,
            grandTotal
        };
    };

    const openEditPortal = async (order) => {
        let full = order;
        try {
            if (!order.order_items || order.order_items.length === 0) {
                full = await adminGetOrderDetails(order.id) || order;
            }
        } catch {
            full = order;
        }

        const ship = typeof full.shipping_address === 'string' ? JSON.parse(full.shipping_address) : (full.shipping_address || {});
        const recipientName = full.customer_shop_name || ship.shopName || ship.name || `${ship.firstName || ''} ${ship.lastName || ''}`.trim() || 'Valued Customer';
        const contactPerson = ship.firstName ? `${ship.firstName} ${ship.lastName || ''}`.trim() : '';
        const phone = full.customer_phone || ship.phone || '';
        const address = full.customer_address || ship.address || '';
        const city = full.customer_city || ship.city || '';
        const state = full.customer_state || ship.state || '';
        const pincode = full.customer_pincode || ship.pincode || '';

        const rawItems = full.order_items || [];
        const items = rawItems.length > 0 ? rawItems.map((item, idx) => ({
            id: item.id || `item-${Date.now()}-${idx}`,
            product_id: item.product_id || null,
            name: item.name || item.title || item.product_name || 'Automotive Key Blank',
            sku: item.sku || '',
            quantity: Math.max(1, Number(item.quantity || 1)),
            price: Math.max(0, Number(item.price || 0))
        })) : [
            { id: `item-${Date.now()}-0`, product_id: null, name: 'Automotive Key Blank', sku: '', quantity: 1, price: Math.max(0, Number(full.subtotal || full.total || 0)) }
        ];

        setEditPortalOrder({
            ...full,
            customer_shop_name: recipientName,
            contact_person: contactPerson,
            customer_phone: phone,
            customer_address: address,
            customer_city: city,
            customer_state: state,
            customer_pincode: pincode,
            courier_name: full.courier_name || 'DTDC',
            tracking_number: full.tracking_number || '',
            order_items: items,
            delivery_fee: Number(full.delivery_fee || 0),
            sender_name: 'S.N.T',
            sender_address: 'Amanpuri B-54, Nangloi, New Delhi - 110041',
            sender_phone: '+91 81787 68308'
        });
    };

    const handlePortalItemChange = (idx, field, value) => {
        if (!editPortalOrder || !editPortalOrder.order_items) return;
        const newItems = [...editPortalOrder.order_items];
        if (field === 'quantity') {
            newItems[idx] = { ...newItems[idx], quantity: Math.max(1, Number(value) || 1) };
        } else if (field === 'price') {
            newItems[idx] = { ...newItems[idx], price: Math.max(0, Number(value) || 0) };
        } else {
            newItems[idx] = { ...newItems[idx], [field]: value };
        }
        setEditPortalOrder({ ...editPortalOrder, order_items: newItems });
    };

    const handleAddPortalItem = () => {
        if (!editPortalOrder) return;
        const newItems = [...(editPortalOrder.order_items || [])];
        newItems.push({
            id: `item-${Date.now()}-${newItems.length}`,
            product_id: null,
            name: '',
            sku: '',
            quantity: 1,
            price: 0
        });
        setEditPortalOrder({ ...editPortalOrder, order_items: newItems });
    };

    const handleRemovePortalItem = (idx) => {
        if (!editPortalOrder || !editPortalOrder.order_items) return;
        if (editPortalOrder.order_items.length <= 1) {
            alert('An order must have at least one product line.');
            return;
        }
        const newItems = editPortalOrder.order_items.filter((_, i) => i !== idx);
        setEditPortalOrder({ ...editPortalOrder, order_items: newItems });
    };

    const handleSaveEditPortal = async (opts = {}) => {
        if (!editPortalOrder) return;
        setSavingEditPortal(true);
        try {
            const items = editPortalOrder.order_items || [];
            const itemsSubtotal = items.reduce((sum, item) => sum + (Number(item.price || 0) * Number(item.quantity || 1)), 0);
            const fee = Math.max(0, Number(editPortalOrder.delivery_fee) || 0);
            const grandTotal = itemsSubtotal + fee;

            const updatePayload = {
                customer_shop_name: editPortalOrder.customer_shop_name,
                contact_person: editPortalOrder.contact_person,
                customer_phone: editPortalOrder.customer_phone,
                customer_address: editPortalOrder.customer_address,
                customer_city: editPortalOrder.customer_city,
                customer_state: editPortalOrder.customer_state,
                customer_pincode: editPortalOrder.customer_pincode,
                courier_name: editPortalOrder.courier_name,
                tracking_number: editPortalOrder.tracking_number,
                delivery_fee: fee,
                subtotal: itemsSubtotal,
                total: grandTotal,
                order_items: items
            };

            const res = await adminUpdateFullOrder(editPortalOrder.id, updatePayload);
            if (res.success) {
                const updatedOrderData = {
                    ...editPortalOrder,
                    ...updatePayload
                };

                setOrders(prev => prev.map(o => o.id === editPortalOrder.id ? { ...o, ...updatedOrderData } : o));
                if (selectedOrder && selectedOrder.id === editPortalOrder.id) {
                    setSelectedOrder(prev => ({ ...prev, ...updatedOrderData }));
                }
                setEditPortalOrder(prev => prev ? { ...prev, ...updatedOrderData } : prev);

                if (opts.andPrint === 'challan') {
                    setEditPortalOrder(null);
                    openBillModal(updatedOrderData);
                } else if (opts.andPrint === 'label') {
                    setEditPortalOrder(null);
                    openPrintLabelModal(updatedOrderData);
                } else if (opts.andPrint === 'invoice') {
                    setEditPortalOrder(null);
                    openTaxInvoiceModal(updatedOrderData);
                } else {
                    alert(`✅ Order #${editPortalOrder.order_number} details & pricing saved successfully!`);
                }
            }
        } catch (err) {
            alert('Failed to save order details: ' + err.message);
        } finally {
            setSavingEditPortal(false);
        }
    };

    const openBillModal = async (order) => {
        let full = order;
        try {
            if (!order.order_items || order.order_items.length === 0) {
                full = await adminGetOrderDetails(order.id) || order;
            }
        } catch {
            full = order;
        }

        const ship = typeof full.shipping_address === 'string' ? JSON.parse(full.shipping_address) : (full.shipping_address || {});
        const recipientName = full.customer_shop_name || ship.shopName || ship.name || `${ship.firstName || ''} ${ship.lastName || ''}`.trim() || 'Valued Customer';
        const contactPerson = ship.firstName ? `${ship.firstName} ${ship.lastName || ''}`.trim() : '';
        const phone = full.customer_phone || ship.phone || '';
        const address = full.customer_address || ship.address || '';
        const city = full.customer_city || ship.city || '';
        const state = full.customer_state || ship.state || '';
        const pincode = full.customer_pincode || ship.pincode || '';

        const rawItems = full.order_items || [];
        const items = rawItems.length > 0 ? rawItems.map((item, idx) => ({
            id: item.id || `item-${Date.now()}-${idx}`,
            product_id: item.product_id || null,
            name: item.name || item.title || item.product_name || 'Automotive Key Blank',
            sku: item.sku || '',
            quantity: Math.max(1, Number(item.quantity || 1)),
            price: Math.max(0, Number(item.price || 0))
        })) : [
            { id: `item-${Date.now()}-0`, product_id: null, name: 'Automotive Key Blank', sku: '', quantity: 1, price: Math.max(0, Number(full.subtotal || full.total || 0)) }
        ];

        setBillOrder({
            ...full,
            customer_shop_name: recipientName,
            contact_person: contactPerson,
            customer_phone: phone,
            customer_address: address,
            customer_city: city,
            customer_state: state,
            customer_pincode: pincode,
            courier_name: full.courier_name || '',
            tracking_number: full.tracking_number || '',
            order_items: items,
            delivery_fee: Number(full.delivery_fee || 0),
            terms_line1: 'Goods Delivered only Approval basic',
            terms_line2: '.Goods sent on approval basis only. Please approve or return within 7 days, else it will be treated as a confirmed'
        });
        setBillShippingCharge(Number(full.delivery_fee || 0));
    };

    const handleSaveOrderShipping = async (orderId, charge) => {
        setSavingShipping(true)
        try {
            const res = await adminUpdateOrderShipping(orderId, charge)
            if (res.success) {
                setBillOrder(prev => prev ? { ...prev, delivery_fee: res.delivery_fee, total: res.total } : prev)
                setOrders(prev => prev.map(o => o.id === orderId ? { ...o, delivery_fee: res.delivery_fee, total: res.total } : o))
                if (selectedOrder && selectedOrder.id === orderId) {
                    setSelectedOrder(prev => prev ? { ...prev, delivery_fee: res.delivery_fee, total: res.total } : prev)
                }
                alert(`✅ Shipping charge of ₹${charge} saved! Updated order total to ₹${res.total}.`)
            }
        } catch (err) {
            alert('Failed to save shipping charge: ' + err.message)
        } finally {
            setSavingShipping(false)
        }
    }

    const handlePrintBill = () => {
        const billElem = document.getElementById('printable-tax-invoice')
        if (!billElem) {
            window.print()
            return
        }

        const clone = billElem.cloneNode(true);
        const origInputs = billElem.querySelectorAll('input, textarea, select');
        const cloneInputs = clone.querySelectorAll('input, textarea, select');
        origInputs.forEach((orig, idx) => {
            const val = orig.value || '';
            const cloneEl = cloneInputs[idx];
            if (!cloneEl) return;

            const isTextarea = orig.tagName.toLowerCase() === 'textarea';
            const rep = document.createElement(isTextarea ? 'div' : 'span');
            rep.textContent = val;
            rep.style.fontFamily = orig.style.fontFamily || 'inherit';
            rep.style.fontSize = orig.style.fontSize || 'inherit';
            rep.style.fontWeight = orig.style.fontWeight || 'inherit';
            rep.style.color = '#000000';
            rep.style.textAlign = orig.style.textAlign || 'left';
            if (isTextarea) {
                rep.style.whiteSpace = 'pre-wrap';
                rep.style.lineHeight = '1.35';
            }
            cloneEl.parentNode.replaceChild(rep, cloneEl);
        });

        clone.querySelectorAll('.no-print').forEach(el => el.remove());

        const iframe = document.createElement('iframe')
        iframe.style.position = 'fixed'
        iframe.style.right = '0'
        iframe.style.bottom = '0'
        iframe.style.width = '0'
        iframe.style.height = '0'
        iframe.style.border = '0'
        document.body.appendChild(iframe)

        const doc = iframe.contentWindow.document
        doc.open()
        doc.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Delivery_Challan_${billOrder?.order_number || 'Challan'}</title>
                <style>
                    @page {
                        size: A4 portrait;
                        margin: 10mm;
                    }
                    * {
                        box-sizing: border-box;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background: #FFFFFF;
                        font-family: Arial, Helvetica, sans-serif;
                        color: #111827;
                    }
                    .bill-printable {
                        width: 100% !important;
                        max-width: 800px !important;
                        margin: 0 auto !important;
                        box-shadow: none !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                    table {
                        border-collapse: collapse;
                        width: 100%;
                    }
                    th, td {
                        border: 1px solid #D1D5DB;
                        padding: 6px 8px;
                        font-size: 12px;
                    }
                    th {
                        background-color: #F3F4F6 !important;
                        font-weight: 700;
                    }
                    .no-print {
                        display: none !important;
                    }
                </style>
            </head>
            <body>
                ${clone.outerHTML}
            </body>
            </html>
        `)
        doc.close()

        setTimeout(() => {
            try {
                iframe.contentWindow.focus()
                iframe.contentWindow.print()
            } catch (err) {
                console.error('Iframe bill print error:', err)
                window.print()
            } finally {
                setTimeout(() => {
                    if (document.body.contains(iframe)) {
                        document.body.removeChild(iframe)
                    }
                }, 1000)
            }
        }, 250)
    }

    const openTaxInvoiceModal = async (order) => {
        let full = order;
        try {
            if (!order.order_items || order.order_items.length === 0) {
                full = await adminGetOrderDetails(order.id) || order;
            }
        } catch {
            full = order;
        }

        const ship = typeof full.shipping_address === 'string' ? JSON.parse(full.shipping_address) : (full.shipping_address || {});
        const recipientName = full.customer_shop_name || ship.shopName || ship.name || `${ship.firstName || ''} ${ship.lastName || ''}`.trim() || 'Smiley N Trader Delhi';
        const phone = full.customer_phone || ship.phone || '';
        const address = `${full.customer_address || ship.address || 'B-54-KH NO-12/2, AMAN PURI, Nangloi'}, ${full.customer_city || ship.city || 'New Delhi'}, ${full.customer_state || ship.state || 'West Delhi, Delhi'}, ${full.customer_pincode || ship.pincode || '110041'}`.trim();

        const rawItems = full.order_items || [];
        const items = rawItems.length > 0 ? rawItems.map((item, idx) => {
            const qty = Number(item.quantity || 1);
            const rawPrice = Number(item.price || 0);
            const baseRate = Math.round((rawPrice / 1.18) * 100) / 100;
            return {
                id: item.id || idx + 1,
                description: item.name || item.title || item.product_name || 'Automotive Key Blank',
                hsn: item.hsn || (idx === 0 ? '8301' : (idx === 1 ? '8401' : '87082900')),
                qty: qty,
                unit: 'Pcs',
                price: baseRate > 0 ? baseRate : rawPrice,
                cgst_rate: 9.00,
                sgst_rate: 9.00
            };
        }) : [
            { id: 1, description: 'Remote Shell', hsn: '8301', qty: 12, unit: 'Pcs', price: 119.17, cgst_rate: 9.00, sgst_rate: 9.00 },
            { id: 2, description: 'Remote Key', hsn: '8401', qty: 2, unit: 'Pcs', price: 330.51, cgst_rate: 9.00, sgst_rate: 9.00 }
        ];

        const curDate = new Date(full.created_at || Date.now());
        const curYear = curDate.getFullYear();
        const nextYearShort = String(curYear + 1).slice(-2);
        const finYear = `${curYear}-${nextYearShort}`;

        const formattedDate = curDate.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-');
        const numPart = full.order_number ? (full.order_number.replace(/\D/g, '').slice(-4) || '1101') : '1101';

        setTaxInvoiceData({
            order_id: full.id,
            seller_gstin: '07AISPU2851R1Z4',
            seller_name: `SMILEY N TRADERS (${finYear})`,
            seller_address: 'Plot No. 132 / B-54, Aman Puri, Main B-Block, Nangloi, New Delhi - 110041',
            seller_contact: 'Tel: +91 81787 68308  Email: smileyntraders@gmail.com',
            copy_type: 'Original Copy',

            invoice_no: numPart,
            invoice_date: formattedDate,
            place_of_supply: full.customer_state ? `${full.customer_state} (07)` : 'Delhi (07)',
            reverse_charge: 'N',
            sale_type: '',
            commodity_code: '',
            party_ir_code: '',

            // Billed To
            billed_name: recipientName,
            billed_address: address,
            billed_pan: '',
            billed_email: ship.email || '',
            billed_mobile: phone ? `+91 ${phone.replace(/\D/g, '').slice(-10)}` : '+91 87500 12909',
            billed_aadhaar: '',
            billed_gstin: '',

            // Shipped To
            shipped_name: recipientName,
            shipped_address: address,
            shipped_pan: '',
            shipped_email: ship.email || '',
            shipped_mobile: phone ? `+91 ${phone.replace(/\D/g, '').slice(-10)}` : '+91 87500 12909',
            shipped_aadhaar: '',
            shipped_gstin: '',

            items: items,
            shipping_charge: Number(full.delivery_fee || 0),

            declaration_line1: 'All keys and transponders are strictly intended for duplication purposes only, not for use in lost key cases. The company not responsible if customer engages in unusual activity.',
            declaration_line2: 'No Return Claim.',

            bank_name: 'Axis Bank',
            bank_ifsc: 'UTIB0000593',
            bank_acc: '918020104116923',

            terms: [
                '1. Goods once sold will not be taken back.',
                '2. Interest @ 18% p.a. will be charged if the payment is not made within the stipulated time.',
                '3. Subject to Delhi Jurisdiction only.'
            ]
        });
    };

    const handlePrintTaxInvoice = () => {
        const invoiceElem = document.getElementById('printable-tally-invoice');
        if (!invoiceElem) {
            window.print();
            return;
        }

        const clone = invoiceElem.cloneNode(true);
        const origInputs = invoiceElem.querySelectorAll('input, textarea, select');
        const cloneInputs = clone.querySelectorAll('input, textarea, select');
        origInputs.forEach((orig, idx) => {
            const val = orig.value || '';
            const cloneEl = cloneInputs[idx];
            if (!cloneEl) return;

            const isTextarea = orig.tagName.toLowerCase() === 'textarea';
            const rep = document.createElement(isTextarea ? 'div' : 'span');
            rep.textContent = val;
            rep.style.fontFamily = orig.style.fontFamily || 'inherit';
            rep.style.fontSize = orig.style.fontSize || 'inherit';
            rep.style.fontWeight = orig.style.fontWeight || 'inherit';
            rep.style.letterSpacing = orig.style.letterSpacing || 'inherit';
            rep.style.color = '#000000';
            rep.style.textAlign = orig.style.textAlign || 'left';
            rep.style.lineHeight = orig.style.lineHeight || 'inherit';

            if (isTextarea) {
                rep.style.display = 'block';
                rep.style.width = '100%';
                rep.style.whiteSpace = 'pre-line';
            } else if (orig.style.width === '100%') {
                rep.style.display = 'block';
                rep.style.width = '100%';
            } else {
                rep.style.display = 'inline-block';
                if (orig.style.flex) {
                    rep.style.flex = orig.style.flex;
                }
                if (orig.style.minWidth) {
                    rep.style.minWidth = orig.style.minWidth;
                }
                if (orig.style.width) {
                    rep.style.width = orig.style.width;
                }
            }

            cloneEl.parentNode.replaceChild(rep, cloneEl);
        });

        clone.querySelectorAll('.no-print').forEach(el => el.remove());

        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);

        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Tax_Invoice_${taxInvoiceData?.invoice_no || 'Tally'}</title>
                <style>
                    @page {
                        size: A4 portrait;
                        margin: 6mm 5mm;
                    }
                    * {
                        box-sizing: border-box;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background: #FFFFFF;
                        font-family: Arial, "Helvetica Neue", Helvetica, sans-serif;
                        color: #000000;
                        font-size: 10px;
                        line-height: 1.25;
                    }
                    .tally-invoice-printable {
                        width: 100% !important;
                        max-width: 800px !important;
                        margin: 0 auto !important;
                        box-shadow: none !important;
                        border: 1.5px solid #000000 !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                    table {
                        border-collapse: collapse;
                        width: 100%;
                    }
                    th, td {
                        border: 1px solid #000000;
                        padding: 2.5px 4px;
                        font-size: 10px;
                    }
                    th {
                        background-color: transparent !important;
                        font-weight: 700;
                    }
                    .no-print {
                        display: none !important;
                    }
                </style>
            </head>
            <body>
                ${clone.outerHTML}
            </body>
            </html>
        `);
        doc.close();

        setTimeout(() => {
            try {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
            } catch (err) {
                console.error('Iframe tax invoice print error:', err);
                window.print();
            } finally {
                setTimeout(() => {
                    if (document.body.contains(iframe)) {
                        document.body.removeChild(iframe);
                    }
                }, 1000);
            }
        }, 250);
    };

    const handleWhatsAppOrder = (order) => {
        const ship = typeof order.shipping_address === 'string' ? JSON.parse(order.shipping_address) : (order.shipping_address || {})
        const rawPhone = order.customer_phone || ship.phone || ''
        const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10)
        if (!cleanPhone) {
            alert('No valid phone number found for this customer.')
            return
        }
        const customerName = order.customer_shop_name || ship.shopName || ship.name || `${ship.firstName || ''} ${ship.lastName || ''}`.trim() || 'Customer'
        const orderNo = order.order_number
        const total = order.total
        const trackingLink = `${window.location.origin}/track/${orderNo}`

        let text = ''
        if (order.status === 'pending_verification') {
            text = `Hello ${customerName}! Thank you for placing Order #${orderNo} (Amount: ₹${total}) on Smiley N Traders. We have received your order details and are verifying your payment. We will notify you once dispatched!`
        } else if (order.status === 'dispatched') {
            text = `Hello ${customerName}! Good news! Your order #${orderNo} has been dispatched via ${order.courier_name || 'Courier'}.\n\n📦 *Tracking / Consignment No:* ${order.tracking_number}\n🔗 *Live Tracking Link:* ${trackingLink}\n\nThank you for choosing Smiley N Traders!`
        } else if (order.status === 'delivered') {
            text = `Hello ${customerName}! Your order #${orderNo} has been delivered. Thank you for your business! Let us know if you need any additional keys or tools.`
        } else {
            text = `Hello ${customerName}! Your order #${orderNo} is confirmed and currently being packed for dispatch. Track here: ${trackingLink}`
        }

        window.open(`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(text)}`, '_blank')
    }

    if (!isAuthenticated) {
        return (
            <div className="admin-container page-enter" style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 16px' }}>
                <div style={{
                    width: '100%',
                    maxWidth: '440px',
                    background: '#FFFFFF',
                    borderRadius: '20px',
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 20px 40px -15px rgba(0,0,0,0.08), 0 0 0 1px rgba(0,0,0,0.02)',
                    padding: '36px 32px',
                    textAlign: 'center'
                }}>
                    <div style={{
                        width: '68px',
                        height: '68px',
                        borderRadius: '18px',
                        background: 'linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%)',
                        border: '1px solid #FDBA74',
                        color: 'var(--cta, #D97706)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.9rem',
                        margin: '0 auto 20px auto',
                        boxShadow: '0 8px 16px -4px rgba(217, 119, 6, 0.15)'
                    }}>
                        <i className="bi bi-shield-lock-fill" />
                    </div>

                    <h2 style={{ fontSize: '1.45rem', fontWeight: '800', color: '#111827', margin: '0 0 6px 0' }}>
                        Admin Portal Access
                    </h2>
                    <p style={{ fontSize: '0.88rem', color: '#6B7280', margin: '0 0 24px 0', lineHeight: '1.4' }}>
                        Enter your administrative master password to access product management and orders.
                    </p>

                    <form onSubmit={handlePasswordSubmit}>
                        <div style={{ position: 'relative', marginBottom: '14px', textAlign: 'left' }}>
                            <label style={{ fontSize: '0.78rem', fontWeight: '700', color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px', display: 'block' }}>
                                Master Password
                            </label>
                            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <i className="bi bi-key" style={{ position: 'absolute', left: '14px', color: '#9CA3AF', fontSize: '1.1rem', pointerEvents: 'none' }} />
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    value={passwordInput}
                                    onChange={(e) => {
                                        setPasswordInput(e.target.value)
                                        if (passwordError) setPasswordError('')
                                    }}
                                    placeholder="Enter admin password..."
                                    autoFocus
                                    style={{
                                        width: '100%',
                                        height: '46px',
                                        padding: '0 44px 0 42px',
                                        borderRadius: '12px',
                                        border: passwordError ? '1.5px solid #EF4444' : '1px solid #D1D5DB',
                                        fontSize: '0.95rem',
                                        outline: 'none',
                                        background: '#F9FAFB',
                                        transition: 'all 0.2s ease'
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    tabIndex={-1}
                                    style={{
                                        position: 'absolute',
                                        right: '12px',
                                        background: 'none',
                                        border: 'none',
                                        color: '#9CA3AF',
                                        cursor: 'pointer',
                                        fontSize: '1rem',
                                        padding: '4px'
                                    }}
                                >
                                    <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                                </button>
                            </div>
                        </div>

                        {passwordError && (
                            <div style={{
                                padding: '10px 14px',
                                borderRadius: '10px',
                                background: '#FEF2F2',
                                border: '1px solid #FCA5A5',
                                color: '#B91C1C',
                                fontSize: '0.84rem',
                                fontWeight: '600',
                                marginBottom: '16px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                textAlign: 'left'
                            }}>
                                <i className="bi bi-exclamation-circle-fill" />
                                {passwordError}
                            </div>
                        )}

                        <button
                            type="submit"
                            style={{
                                width: '100%',
                                height: '48px',
                                background: 'var(--cta, #B88424)',
                                color: '#FFFFFF',
                                border: 'none',
                                borderRadius: '12px',
                                fontSize: '0.95rem',
                                fontWeight: '700',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                cursor: 'pointer',
                                boxShadow: '0 4px 12px rgba(184, 132, 36, 0.25)',
                                transition: 'all 0.2s ease'
                            }}
                        >
                            <i className="bi bi-unlock-fill" /> Unlock Admin Panel
                        </button>
                    </form>

                    <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #F3F4F6' }}>
                        <Link to="/" style={{ color: '#6B7280', fontSize: '0.85rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <i className="bi bi-arrow-left" /> Back to Store
                        </Link>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="admin-container">
            <header className="admin-header">
                <div className="admin-header__info">
                    <h1><i className="bi bi-shield-lock-fill" style={{ color: 'var(--cta, #B88424)' }} /> Smiley N Traders</h1>
                    <p>Store Admin &bull; Inventory, Orders & Dispatch</p>
                </div>
                <div className="admin-header__actions">
                    <button
                        className="btn btn-outline-danger admin-btn-action"
                        onClick={handleLockAdmin}
                        title="Lock and sign out of admin panel"
                    >
                        <i className="bi bi-lock-fill" />
                        <span>Lock Admin</span>
                    </button>
                    <button
                        className="btn btn-outline-primary admin-btn-action"
                        onClick={handleSyncMockData}
                        disabled={syncing}
                    >
                        <i className={`bi ${syncing ? 'bi-arrow-repeat bi-spin' : 'bi-database-fill-gear'}`} />
                        <span>{syncing ? 'Syncing...' : 'Sync Database'}</span>
                    </button>
                </div>
            </header>

            <div className="admin-tabs">
                <button className={`admin-tab ${tab === 'products' ? 'active' : ''}`} onClick={() => setTab('products')}>
                    <i className="bi bi-box-seam" />
                    <span>Products</span>
                </button>
                <button className={`admin-tab ${tab === 'collections' ? 'active' : ''}`} onClick={() => setTab('collections')}>
                    <i className="bi bi-grid-3x3-gap-fill" />
                    <span>Collections</span>
                </button>
                <button className={`admin-tab ${tab === 'homepage' ? 'active' : ''}`} onClick={() => setTab('homepage')}>
                    <i className="bi bi-house-gear-fill" />
                    <span>Showcase</span>
                </button>
                <button className={`admin-tab ${tab === 'bulk' ? 'active' : ''}`} onClick={() => setTab('bulk')}>
                    <i className="bi bi-check2-square" />
                    <span>Bulk Edit</span>
                </button>
                <button className={`admin-tab ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>
                    <i className="bi bi-receipt" />
                    <span>Orders</span>
                    {(() => {
                        const pendingCount = orders.filter(o => o.status === 'pending_verification' || o.status === 'pending').length;
                        return pendingCount > 0 ? <span className="admin-tab__badge">{pendingCount}</span> : null;
                    })()}
                </button>
            </div>

            <div className="admin-content">
                {loading ? <div className="spinner-border" /> : (
                    <>
                        {/* ── PRODUCTS TAB ── */}
                        {tab === 'products' && (
                            <div className="admin-panel">
                                <div className="admin-panel__header admin-products-toolbar">
                                    <div className="admin-panel__title-group">
                                        <h2 style={{ margin: 0 }}>Product Database</h2>
                                        <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: '#6B7280' }}>
                                            Showing {filteredAdminProducts.length} of {products.length} products
                                        </p>
                                    </div>
                                    <div className="admin-products-controls">
                                        <div className="admin-search-box">
                                            <input
                                                type="text"
                                                className="form-control form-control-sm"
                                                placeholder="Search name, subcategory, SKU..."
                                                value={adminSearch}
                                                onChange={e => setAdminSearch(e.target.value)}
                                            />
                                            <i className="bi bi-search search-icon" />
                                            {adminSearch && (
                                                <button onClick={() => setAdminSearch('')} className="search-clear-btn" type="button">
                                                    <i className="bi bi-x" />
                                                </button>
                                            )}
                                        </div>
                                        <button className="btn btn-primary btn-sm btn-add-product" onClick={() => openProductModal(null)} type="button">
                                            <i className="bi bi-plus-lg" /> <span>Add Product</span>
                                        </button>
                                    </div>
                                </div>

                                {/* Bulk Subcategory Assignment Bar for Products Tab */}
                                <div className="bulk-actions-bar" style={{
                                    background: selectedProductIds.size > 0 ? '#1E293B' : '#FFFFFF',
                                    border: selectedProductIds.size > 0 ? '1.5px solid var(--primary-color)' : '1px solid var(--border-color)',
                                    color: selectedProductIds.size > 0 ? '#FFFFFF' : 'var(--text-color)',
                                    boxShadow: selectedProductIds.size > 0 ? '0 8px 24px rgba(0, 0, 0, 0.22)' : '0 6px 20px rgba(0, 0, 0, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)',
                                    transition: 'all 0.2s ease',
                                    marginBottom: '16px'
                                }}>
                                    <div className="bulk-actions-info">
                                        <span className={selectedProductIds.size > 0 ? "bulk-selected-pill" : "badge badge-light"} style={selectedProductIds.size === 0 ? { border: '1px solid #D1D5DB', padding: '5px 10px', fontSize: '0.8rem', fontWeight: 600 } : {}}>
                                            <i className="bi bi-check2-square" style={{ marginRight: '6px' }} />
                                            {selectedProductIds.size > 0 ? `${selectedProductIds.size} Selected` : 'Bulk Selection (0 Selected)'}
                                        </span>
                                        <button
                                            type="button"
                                            className={`btn btn-sm ${selectedProductIds.size > 0 ? 'btn-outline-light' : 'btn-outline-primary'}`}
                                            style={{ fontSize: '0.8rem', padding: '3px 10px' }}
                                            onClick={() => handleSelectAllProducts(filteredAdminProducts)}
                                        >
                                            <i className="bi bi-check-all" /> {filteredAdminProducts.length > 0 && filteredAdminProducts.every(p => selectedProductIds.has(p.id)) ? 'Deselect All' : `Select All Visible (${filteredAdminProducts.length})`}
                                        </button>
                                        {selectedProductIds.size === 0 && (
                                            <span style={{ fontSize: '0.82rem', color: '#6B7280' }}>
                                                Check product boxes below to reassign categories or subcategories in bulk.
                                            </span>
                                        )}
                                    </div>

                                    {selectedProductIds.size > 0 && (
                                        <div className="bulk-actions-controls">
                                            <span style={{ fontSize: '0.85rem', color: '#CBD5E1', fontWeight: 600 }}>Category:</span>
                                            <input
                                                type="text"
                                                list="bulk-categories-list-main"
                                                className="bulk-subcat-input"
                                                placeholder="Assign Category..."
                                                value={bulkCategoryInput}
                                                onChange={e => setBulkCategoryInput(e.target.value)}
                                            />
                                            <datalist id="bulk-categories-list-main">
                                                {allUniqueCategories.map(cat => (
                                                    <option key={cat} value={cat} />
                                                ))}
                                            </datalist>

                                            <span style={{ fontSize: '0.85rem', color: '#CBD5E1', fontWeight: 600 }}>Subcategory:</span>
                                            <input
                                                type="text"
                                                list="bulk-subcategories-list-main"
                                                className="bulk-subcat-input"
                                                placeholder="Assign Subcategory..."
                                                value={bulkSubcategoryInput}
                                                onChange={e => setBulkSubcategoryInput(e.target.value)}
                                            />
                                            <datalist id="bulk-subcategories-list-main">
                                                {allUniqueSubcategories.map(sub => (
                                                    <option key={sub} value={sub} />
                                                ))}
                                            </datalist>

                                            <button
                                                type="button"
                                                className="btn btn-primary btn-sm"
                                                disabled={bulkLoading || (!bulkCategoryInput.trim() && !bulkSubcategoryInput.trim())}
                                                onClick={handleApplyBulkChanges}
                                                style={{ fontWeight: 700 }}
                                            >
                                                <i className="bi bi-check2-circle" /> {bulkLoading ? 'Updating...' : `Apply to ${selectedProductIds.size} Products`}
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-outline-light btn-sm"
                                                onClick={() => {
                                                    setSelectedProductIds(new Set());
                                                    setBulkCategoryInput('');
                                                    setBulkSubcategoryInput('');
                                                }}
                                            >
                                                Clear
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <div className="table-responsive">
                                    <table className="admin-table">
                                        <thead>
                                            <tr>
                                                <th style={{ width: '40px' }}>
                                                    <input
                                                        type="checkbox"
                                                        className="admin-checkbox"
                                                        checked={filteredAdminProducts.length > 0 && filteredAdminProducts.every(p => selectedProductIds.has(p.id))}
                                                        onChange={() => handleSelectAllProducts(filteredAdminProducts)}
                                                        title="Select all products"
                                                    />
                                                </th>
                                                <th>ID</th>
                                                <th>Image</th>
                                                <th>Name</th>
                                                <th>Price</th>
                                                <th>Category</th>
                                                <th>Subcategory</th>
                                                <th>Stock</th>
                                                <th>Featured</th>
                                                <th>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredAdminProducts.map(p => (
                                                <tr key={p.id} style={{ background: selectedProductIds.has(p.id) ? 'rgba(184, 132, 36, 0.08)' : undefined }}>
                                                    <td>
                                                        <input
                                                            type="checkbox"
                                                            className="admin-checkbox"
                                                            checked={selectedProductIds.has(p.id)}
                                                            onChange={() => toggleSelectProduct(p.id)}
                                                        />
                                                    </td>
                                                    <td>{p.id}</td>
                                                    <td>
                                                        <img
                                                            src={formatImageUrl(p.image_url)}
                                                            alt=""
                                                            width="40"
                                                            height="40"
                                                            loading="lazy"
                                                            decoding="async"
                                                            referrerPolicy="no-referrer"
                                                            onError={handleAdminImgError}
                                                            style={{ objectFit: 'contain', borderRadius: '4px', border: '1px solid #E5E7EB', backgroundColor: '#F9FAFB' }}
                                                        />
                                                    </td>
                                                    <td>
                                                        <strong>{p.name}</strong>
                                                        {p.sku && (
                                                            <div style={{ fontSize: '0.75rem', color: '#6B7280', fontFamily: 'monospace', marginTop: '2px' }}>
                                                                SKU: {p.sku}
                                                            </div>
                                                        )}


                                                    </td>
                                                    <td>₹{p.price}</td>
                                                    <td><span className="badge badge-secondary">{p.category}</span></td>
                                                    <td>{p.subcategory ? <span className="badge badge-light" style={{ border: '1px solid #D1D5DB', fontSize: '0.75rem', fontWeight: 600 }}>{p.subcategory}</span> : <span style={{ color: '#9CA3AF' }}>-</span>}</td>
                                                    <td>
                                                        {p.in_stock !== false ? (
                                                            <span className="badge" style={{ backgroundColor: '#D1FAE5', color: '#065F46', border: '1px solid #A7F3D0', fontSize: '0.75rem', fontWeight: 700, padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                <i className="bi bi-check-circle-fill" /> In Stock
                                                            </span>
                                                        ) : (
                                                            <span className="badge" style={{ backgroundColor: '#FEE2E2', color: '#991B1B', border: '1px solid #FECACA', fontSize: '0.75rem', fontWeight: 700, padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                <i className="bi bi-x-circle-fill" /> Out of Stock
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        {p.is_featured ? (
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm admin-icon-btn"
                                                                onClick={() => handleToggleProductFeatured(p.id, false)}
                                                                data-tooltip="Featured (Click to Unfeature)"
                                                                title="Featured on Homepage - Click to Unfeature"
                                                                aria-label="Unfeature Product"
                                                                style={{
                                                                    backgroundColor: '#FEF3C7',
                                                                    color: '#D97706',
                                                                    border: '1px solid #FCD34D',
                                                                    cursor: 'pointer'
                                                                }}
                                                            >
                                                                <i className="bi bi-star-fill" />
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-secondary admin-icon-btn"
                                                                onClick={() => handleToggleProductFeatured(p.id, true)}
                                                                data-tooltip="Feature on Homepage"
                                                                title="Click to Feature on Homepage"
                                                                aria-label="Feature Product"
                                                            >
                                                                <i className="bi bi-star" />
                                                            </button>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <div className="admin-icon-actions">
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-primary admin-icon-btn"
                                                                onClick={() => openProductModal(p)}
                                                                data-tooltip="Edit Product"
                                                                title="Edit Product"
                                                                aria-label="Edit Product"
                                                            >
                                                                <i className="bi bi-pencil" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-danger admin-icon-btn"
                                                                onClick={() => handleDeleteProduct(p.id)}
                                                                data-tooltip="Delete Product"
                                                                title="Delete Product"
                                                                aria-label="Delete Product"
                                                            >
                                                                <i className="bi bi-trash" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* ── COLLECTIONS TAB ── */}
                        {tab === 'collections' && (
                            <div className="admin-panel">
                                {!selectedCollectionSubcategory ? (
                                    /* VIEW 1: CATEGORIES & SUBCATEGORIES OVERVIEW */
                                    <div className="collections-overview">
                                        <div className="admin-panel__header" style={{ marginBottom: '8px' }}>
                                            <div>
                                                <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                    <i className="bi bi-folder2-open" style={{ color: 'var(--primary-color)' }} />
                                                    Collections & Subcategories
                                                </h2>
                                                <p style={{ margin: '4px 0 0 0', fontSize: '0.88rem', color: '#6B7280' }}>
                                                    Browse products organized by Category. Open any category's dropdown to see subcategories, rename categories/subcategories across all products, or click to view its products.
                                                </p>
                                            </div>
                                        </div>

                                        {/* Stats Bar */}
                                        <div className="collections-stats-bar">
                                            <div className="collections-stat-item">
                                                <div className="collections-stat-icon">
                                                    <i className="bi bi-tags-fill" />
                                                </div>
                                                <div className="collections-stat-info">
                                                    <div className="num">{collectionsStats.totalCats}</div>
                                                    <div className="lbl">Categories</div>
                                                </div>
                                            </div>
                                            <div className="collections-stat-item">
                                                <div className="collections-stat-icon">
                                                    <i className="bi bi-diagram-3-fill" />
                                                </div>
                                                <div className="collections-stat-info">
                                                    <div className="num">{collectionsStats.totalSubcats}</div>
                                                    <div className="lbl">Subcategories</div>
                                                </div>
                                            </div>
                                            <div className="collections-stat-item">
                                                <div className="collections-stat-icon">
                                                    <i className="bi bi-box-seam-fill" />
                                                </div>
                                                <div className="collections-stat-info">
                                                    <div className="num">{collectionsStats.totalProducts}</div>
                                                    <div className="lbl">Catalog Products</div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Quick Dropdown Jump Bar */}
                                        <div className="collections-jump-bar">
                                            <div className="collections-jump-label">
                                                <i className="bi bi-lightning-charge-fill" style={{ color: 'var(--primary-color)' }} />
                                                Quick Jump:
                                            </div>
                                            <select
                                                className="form-control"
                                                style={{ width: '220px', padding: '8px 12px', fontSize: '0.88rem' }}
                                                value={quickCategorySelect}
                                                onChange={(e) => {
                                                    setQuickCategorySelect(e.target.value);
                                                    setQuickSubcategorySelect('');
                                                }}
                                            >
                                                <option value="">Select Category...</option>
                                                {collectionsTree.map(c => (
                                                    <option key={c.category} value={c.category}>
                                                        {c.category} ({c.count})
                                                    </option>
                                                ))}
                                            </select>

                                            <select
                                                className="form-control"
                                                style={{ width: '240px', padding: '8px 12px', fontSize: '0.88rem' }}
                                                value={quickSubcategorySelect}
                                                disabled={!quickCategorySelect}
                                                onChange={(e) => {
                                                    const sub = e.target.value;
                                                    setQuickSubcategorySelect(sub);
                                                    if (sub) {
                                                        setSelectedCollectionCategory(quickCategorySelect);
                                                        setSelectedCollectionSubcategory(sub);
                                                    }
                                                }}
                                            >
                                                <option value="">Select Subcategory...</option>
                                                {quickCategorySelect && (
                                                    <option value="all">View All in {quickCategorySelect}</option>
                                                )}
                                                {quickCategorySelect && (
                                                    collectionsTree
                                                        .find(c => c.category === quickCategorySelect)
                                                        ?.subcategoriesList.map(s => (
                                                            <option key={s.name} value={s.name}>
                                                                {s.name} ({s.count})
                                                            </option>
                                                        ))
                                                )}
                                            </select>

                                            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                                                <input
                                                    type="text"
                                                    className="form-control"
                                                    placeholder="Filter categories or subcategories..."
                                                    value={collectionSearch}
                                                    onChange={e => setCollectionSearch(e.target.value)}
                                                    style={{ padding: '8px 12px 8px 32px', fontSize: '0.88rem' }}
                                                />
                                                <i className="bi bi-search" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#9CA3AF', fontSize: '0.8rem' }} />
                                                {collectionSearch && (
                                                    <button onClick={() => setCollectionSearch('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', color: '#9CA3AF', cursor: 'pointer', padding: 0 }}>
                                                        <i className="bi bi-x-circle-fill" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* Category Cards Grid with Dropdowns and Rename */}
                                        <div className="collections-grid">
                                            {filteredCollectionsTree.map(cat => {
                                                const isOpen = !!openCategoryDropdown[cat.category];
                                                return (
                                                    <div key={cat.category} className="collection-card">
                                                        <div className="collection-card__head">
                                                            <h3 className="collection-card__title">
                                                                <i className="bi bi-folder-fill" style={{ color: 'var(--primary-color)' }} />
                                                                {cat.category}
                                                            </h3>
                                                            <div className="collection-card__meta" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-outline-secondary btn-sm"
                                                                    style={{ padding: '2px 8px', fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                                                    title={`Rename Category "${cat.category}" across all products`}
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setRenameModal({
                                                                            open: true,
                                                                            type: 'category',
                                                                            category: cat.category,
                                                                            oldName: cat.category,
                                                                            newName: cat.category,
                                                                            count: cat.count
                                                                        });
                                                                    }}
                                                                >
                                                                    <i className="bi bi-pencil" /> Rename
                                                                </button>
                                                                <span className="collection-badge-count">{cat.count} items</span>
                                                            </div>
                                                        </div>
                                                        <div className="collection-card__body">
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', color: '#6B7280', marginBottom: '4px' }}>
                                                                <span>Subcategories ({cat.subcategoriesList.length})</span>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-link"
                                                                    style={{ padding: 0, fontSize: '0.82rem', color: 'var(--primary-color)', textDecoration: 'none', fontWeight: 600 }}
                                                                    onClick={() => {
                                                                        setSelectedCollectionCategory(cat.category);
                                                                        setSelectedCollectionSubcategory('all');
                                                                    }}
                                                                >
                                                                    View All ({cat.count})
                                                                </button>
                                                            </div>

                                                            {/* Dropdown toggle button */}
                                                            <button
                                                                type="button"
                                                                className={`collection-dropdown-trigger ${isOpen ? 'open' : ''}`}
                                                                onClick={() => toggleCategoryDropdown(cat.category)}
                                                            >
                                                                <span>
                                                                    <i className="bi bi-diagram-3" style={{ marginRight: '6px' }} />
                                                                    {isOpen ? 'Hide Subcategories' : `Browse Subcategories (${cat.subcategoriesList.length})`}
                                                                </span>
                                                                <i className={`bi ${isOpen ? 'bi-chevron-up' : 'bi-chevron-down'}`} />
                                                            </button>

                                                            {/* Subcategories dropdown list with Rename icons */}
                                                            {isOpen && (
                                                                <div className="collection-subcats-list">
                                                                    {cat.subcategoriesList.map(sub => (
                                                                        <div key={sub.name} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                                            <button
                                                                                type="button"
                                                                                className="collection-subcat-item"
                                                                                style={{ flex: 1 }}
                                                                                onClick={() => {
                                                                                    setSelectedCollectionCategory(cat.category);
                                                                                    setSelectedCollectionSubcategory(sub.name);
                                                                                }}
                                                                            >
                                                                                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                                                    <i className="bi bi-arrow-return-right" style={{ color: '#9CA3AF', fontSize: '0.8rem' }} />
                                                                                    <strong>{sub.name}</strong>
                                                                                </span>
                                                                                <span className="count-badge">
                                                                                    {sub.count} products
                                                                                    <i className="bi bi-chevron-right" style={{ marginLeft: 4, fontSize: '0.75rem' }} />
                                                                                </span>
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                className="btn btn-sm"
                                                                                style={{ border: '1px solid #E2E8F0', background: '#FFFFFF', borderRadius: '8px', padding: '6px 9px', color: '#64748B', cursor: 'pointer' }}
                                                                                title={`Rename subcategory "${sub.name}" across all products`}
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setRenameModal({
                                                                                        open: true,
                                                                                        type: 'subcategory',
                                                                                        category: cat.category,
                                                                                        oldName: sub.name,
                                                                                        newName: sub.name,
                                                                                        count: sub.count
                                                                                    });
                                                                                }}
                                                                            >
                                                                                <i className="bi bi-pencil" />
                                                                            </button>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    /* VIEW 2: PRODUCTS FOR SELECTED SUBCATEGORY */
                                    <div className="collection-products-view">
                                        {/* Breadcrumb Navigation & Back Button */}
                                        <div className="collection-breadcrumbs-bar">
                                            <div className="collection-breadcrumbs">
                                                <button
                                                    type="button"
                                                    className="crumb-link"
                                                    onClick={() => {
                                                        setSelectedCollectionSubcategory(null);
                                                        setCollectionProductSearch('');
                                                    }}
                                                >
                                                    <i className="bi bi-arrow-left" style={{ marginRight: 4 }} />
                                                    All Collections
                                                </button>
                                                <span className="separator">/</span>
                                                <span style={{ fontWeight: 600, color: '#4B5563' }}>{selectedCollectionCategory}</span>
                                                <span className="separator">/</span>
                                                <span className="active-crumb">
                                                    {selectedCollectionSubcategory === 'all' ? 'All Products' : selectedCollectionSubcategory}
                                                </span>
                                            </div>

                                            <button
                                                type="button"
                                                className="btn btn-outline-secondary btn-sm"
                                                onClick={() => {
                                                    setSelectedCollectionSubcategory(null);
                                                    setCollectionProductSearch('');
                                                }}
                                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                            >
                                                <i className="bi bi-grid" /> View All Categories
                                            </button>
                                        </div>

                                        {/* Subcategory Toolbar: Switchers, Search, and Add Product */}
                                        <div className="collection-products-toolbar">
                                            <div className="collection-switchers">
                                                {/* Switch Category */}
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                    <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#6B7280' }}>Category:</span>
                                                    <select
                                                        className="form-control form-control-sm"
                                                        style={{ width: '180px', fontWeight: 600 }}
                                                        value={selectedCollectionCategory || ''}
                                                        onChange={(e) => {
                                                            const newCat = e.target.value;
                                                            setSelectedCollectionCategory(newCat);
                                                            setSelectedCollectionSubcategory('all');
                                                        }}
                                                    >
                                                        {collectionsTree.map(c => (
                                                            <option key={c.category} value={c.category}>{c.category}</option>
                                                        ))}
                                                    </select>
                                                </div>

                                                {/* Switch Subcategory */}
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                    <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#6B7280' }}>Subcategory:</span>
                                                    <select
                                                        className="form-control form-control-sm"
                                                        style={{ width: '210px', fontWeight: 600 }}
                                                        value={selectedCollectionSubcategory || ''}
                                                        onChange={(e) => setSelectedCollectionSubcategory(e.target.value)}
                                                    >
                                                        <option value="all">All Subcategories</option>
                                                        {currentCategorySubcategories.map(s => (
                                                            <option key={s.name} value={s.name}>
                                                                {s.name} ({s.count})
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            </div>

                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                                {/* Search inside subcategory */}
                                                <div style={{ position: 'relative', width: '240px' }}>
                                                    <input
                                                        type="text"
                                                        className="form-control form-control-sm"
                                                        placeholder="Search in this subcategory..."
                                                        value={collectionProductSearch}
                                                        onChange={e => setCollectionProductSearch(e.target.value)}
                                                        style={{ paddingLeft: '28px' }}
                                                    />
                                                    <i className="bi bi-search" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#9CA3AF', fontSize: '0.78rem' }} />
                                                    {collectionProductSearch && (
                                                        <button onClick={() => setCollectionProductSearch('')} style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', color: '#9CA3AF', cursor: 'pointer', padding: 0 }}>
                                                            <i className="bi bi-x-circle-fill" />
                                                        </button>
                                                    )}
                                                </div>

                                                {/* Add Product prefilled */}
                                                <button
                                                    className="btn btn-primary btn-sm"
                                                    onClick={() => openProductModal(null, selectedCollectionCategory, selectedCollectionSubcategory === 'all' ? '' : selectedCollectionSubcategory)}
                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                                >
                                                    <i className="bi bi-plus" /> Add Product
                                                </button>
                                            </div>
                                        </div>

                                        {/* Subcategory Summary Banner & Rename Button */}
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 16px', background: '#FAFAFA', borderRadius: '10px', border: '1px solid #F1F5F9', flexWrap: 'wrap', gap: '10px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                                                <strong style={{ fontSize: '1.1rem', color: '#111827' }}>
                                                    {selectedCollectionSubcategory === 'all' ? `All ${selectedCollectionCategory} Products` : selectedCollectionSubcategory}
                                                </strong>
                                                <span style={{ fontSize: '0.85rem', color: '#6B7280' }}>
                                                    Category: <span className="badge badge-secondary">{selectedCollectionCategory}</span>
                                                </span>
                                                {selectedCollectionSubcategory !== 'all' && (
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-secondary"
                                                        style={{ fontSize: '0.78rem', padding: '2px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}
                                                        onClick={() => {
                                                            const count = collectionFilteredProducts.length;
                                                            setRenameModal({
                                                                open: true,
                                                                type: 'subcategory',
                                                                category: selectedCollectionCategory,
                                                                oldName: selectedCollectionSubcategory,
                                                                newName: selectedCollectionSubcategory,
                                                                count
                                                            });
                                                        }}
                                                    >
                                                        <i className="bi bi-pencil" /> Rename Subcategory
                                                    </button>
                                                )}
                                            </div>
                                            <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--primary-color)' }}>
                                                {collectionFilteredProducts.length} {collectionFilteredProducts.length === 1 ? 'Product' : 'Products'} found
                                            </span>
                                        </div>

                                        {/* Bulk Subcategory Assignment Bar for Collections View */}
                                        <div className="bulk-actions-bar" style={{
                                            background: selectedProductIds.size > 0 ? '#1E293B' : '#FFFFFF',
                                            border: selectedProductIds.size > 0 ? '1.5px solid var(--primary-color)' : '1px solid var(--border-color)',
                                            color: selectedProductIds.size > 0 ? '#FFFFFF' : 'var(--text-color)',
                                            boxShadow: selectedProductIds.size > 0 ? '0 8px 24px rgba(0, 0, 0, 0.22)' : '0 6px 20px rgba(0, 0, 0, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)',
                                            transition: 'all 0.2s ease',
                                            marginBottom: '16px'
                                        }}>
                                            <div className="bulk-actions-info">
                                                <span className={selectedProductIds.size > 0 ? "bulk-selected-pill" : "badge badge-light"} style={selectedProductIds.size === 0 ? { border: '1px solid #D1D5DB', padding: '5px 10px', fontSize: '0.8rem', fontWeight: 600 } : {}}>
                                                    <i className="bi bi-check2-square" style={{ marginRight: '6px' }} />
                                                    {selectedProductIds.size > 0 ? `${selectedProductIds.size} Selected` : 'Bulk Selection (0 Selected)'}
                                                </span>
                                                <button
                                                    type="button"
                                                    className={`btn btn-sm ${selectedProductIds.size > 0 ? 'btn-outline-light' : 'btn-outline-primary'}`}
                                                    style={{ fontSize: '0.8rem', padding: '3px 10px' }}
                                                    onClick={() => handleSelectAllProducts(collectionFilteredProducts)}
                                                >
                                                    <i className="bi bi-check-all" /> {collectionFilteredProducts.length > 0 && collectionFilteredProducts.every(p => selectedProductIds.has(p.id)) ? 'Deselect All' : `Select All (${collectionFilteredProducts.length})`}
                                                </button>
                                                {selectedProductIds.size === 0 && (
                                                    <span style={{ fontSize: '0.82rem', color: '#6B7280' }}>
                                                        Check product boxes below to reassign categories or subcategories in bulk.
                                                    </span>
                                                )}
                                            </div>

                                            {selectedProductIds.size > 0 && (
                                                <div className="bulk-actions-controls">
                                                    <span style={{ fontSize: '0.85rem', color: '#CBD5E1', fontWeight: 600 }}>Category:</span>
                                                    <input
                                                        type="text"
                                                        list="bulk-categories-list-coll"
                                                        className="bulk-subcat-input"
                                                        placeholder="Assign Category..."
                                                        value={bulkCategoryInput}
                                                        onChange={e => setBulkCategoryInput(e.target.value)}
                                                    />
                                                    <datalist id="bulk-categories-list-coll">
                                                        {allUniqueCategories.map(cat => (
                                                            <option key={cat} value={cat} />
                                                        ))}
                                                    </datalist>

                                                    <span style={{ fontSize: '0.85rem', color: '#CBD5E1', fontWeight: 600 }}>Subcategory:</span>
                                                    <input
                                                        type="text"
                                                        list="bulk-subcategories-list-coll"
                                                        className="bulk-subcat-input"
                                                        placeholder="Assign Subcategory..."
                                                        value={bulkSubcategoryInput}
                                                        onChange={e => setBulkSubcategoryInput(e.target.value)}
                                                    />
                                                    <datalist id="bulk-subcategories-list-coll">
                                                        {allUniqueSubcategories.map(sub => (
                                                            <option key={sub} value={sub} />
                                                        ))}
                                                    </datalist>

                                                    <button
                                                        type="button"
                                                        className="btn btn-primary btn-sm"
                                                        disabled={bulkLoading || (!bulkCategoryInput.trim() && !bulkSubcategoryInput.trim())}
                                                        onClick={handleApplyBulkChanges}
                                                        style={{ fontWeight: 700 }}
                                                    >
                                                        <i className="bi bi-check2-circle" /> {bulkLoading ? 'Updating...' : `Apply to ${selectedProductIds.size} Products`}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn btn-outline-light btn-sm"
                                                        onClick={() => {
                                                            setSelectedProductIds(new Set());
                                                            setBulkCategoryInput('');
                                                            setBulkSubcategoryInput('');
                                                        }}
                                                    >
                                                        Clear
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {/* Table of products in this subcategory */}
                                        <div className="table-responsive">
                                            <table className="admin-table">
                                                <thead>
                                                    <tr>
                                                        <th style={{ width: '40px' }}>
                                                            <input
                                                                type="checkbox"
                                                                className="admin-checkbox"
                                                                checked={collectionFilteredProducts.length > 0 && collectionFilteredProducts.every(p => selectedProductIds.has(p.id))}
                                                                onChange={() => handleSelectAllProducts(collectionFilteredProducts)}
                                                                title="Select all"
                                                            />
                                                        </th>
                                                        <th>ID</th>
                                                        <th>Image</th>
                                                        <th>Name</th>
                                                        <th>Price</th>
                                                        <th>Brand</th>
                                                        <th>Subcategory</th>
                                                        <th>Stock</th>
                                                        <th>Actions</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {collectionFilteredProducts.length === 0 ? (
                                                        <tr>
                                                            <td colSpan="9" style={{ textAlign: 'center', padding: '40px 20px', color: '#6B7280' }}>
                                                                <i className="bi bi-inbox" style={{ fontSize: '2rem', display: 'block', marginBottom: '8px', color: '#D1D5DB' }} />
                                                                No products found in this subcategory.
                                                            </td>
                                                        </tr>
                                                    ) : (
                                                        collectionFilteredProducts.map(p => (
                                                            <tr key={p.id} style={{ background: selectedProductIds.has(p.id) ? 'rgba(184, 132, 36, 0.08)' : undefined }}>
                                                                <td>
                                                                    <input
                                                                        type="checkbox"
                                                                        className="admin-checkbox"
                                                                        checked={selectedProductIds.has(p.id)}
                                                                        onChange={() => toggleSelectProduct(p.id)}
                                                                    />
                                                                </td>
                                                                <td>{p.id}</td>
                                                                <td>
                                                                    <img
                                                                        src={formatImageUrl(p.image_url)}
                                                                        alt=""
                                                                        width="40"
                                                                        height="40"
                                                                        loading="lazy"
                                                                        decoding="async"
                                                                        referrerPolicy="no-referrer"
                                                                        onError={handleAdminImgError}
                                                                        style={{ objectFit: 'contain', borderRadius: '4px', border: '1px solid #E5E7EB', backgroundColor: '#F9FAFB' }}
                                                                    />
                                                                </td>
                                                                <td>
                                                                    <strong>{p.name}</strong>
                                                                    {p.sku && (
                                                                        <div style={{ fontSize: '0.75rem', color: '#6B7280', fontFamily: 'monospace', marginTop: '2px' }}>
                                                                            SKU: {p.sku}
                                                                        </div>
                                                                    )}
                                                                </td>
                                                                <td>₹{p.price}</td>
                                                                <td>{p.brand || '-'}</td>
                                                                <td>
                                                                    <span className="badge badge-light" style={{ border: '1px solid #D1D5DB', fontSize: '0.75rem', fontWeight: 600 }}>
                                                                        {p.subcategory || selectedCollectionSubcategory}
                                                                    </span>
                                                                </td>
                                                                <td>
                                                                    {p.in_stock !== false ? (
                                                                        <span className="badge" style={{ backgroundColor: '#D1FAE5', color: '#065F46', border: '1px solid #A7F3D0', fontSize: '0.75rem', fontWeight: 700, padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                            <i className="bi bi-check-circle-fill" /> In Stock
                                                                        </span>
                                                                    ) : (
                                                                        <span className="badge" style={{ backgroundColor: '#FEE2E2', color: '#991B1B', border: '1px solid #FECACA', fontSize: '0.75rem', fontWeight: 700, padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                            <i className="bi bi-x-circle-fill" /> Out of Stock
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td>
                                                                    <button className="btn btn-sm btn-outline-primary" onClick={() => openProductModal(p)} style={{ marginRight: 8 }}>
                                                                        <i className="bi bi-pencil" /> Edit
                                                                    </button>
                                                                    <button className="btn btn-sm btn-outline-danger" onClick={() => handleDeleteProduct(p.id)}>
                                                                        <i className="bi bi-trash" /> Delete
                                                                    </button>
                                                                </td>
                                                            </tr>
                                                        ))
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ── HOMEPAGE SHOWCASE MANAGER TAB ── */}
                        {tab === 'homepage' && (
                            <div className="admin-panel">
                                <div className="admin-panel__header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                                    <div>
                                        <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
                                            <i className="bi bi-house-gear-fill" style={{ color: 'var(--primary-color)' }} />
                                            Homepage Showcase Customizer
                                        </h2>
                                        <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: '#6B7280' }}>
                                            Customize your Hero carousel slides, rearrange Collection order, and curate Featured products.
                                        </p>
                                    </div>
                                    {homepageNotice && (
                                        <div className="alert alert-success py-1 px-3 mb-0" style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                                            <i className="bi bi-check-circle-fill me-1" /> {homepageNotice}
                                        </div>
                                    )}
                                </div>

                                {/* Sub Tabs Navigation */}
                                <div className="homepage-subtabs">
                                    <button
                                        type="button"
                                        className={`btn btn-sm ${homepageSubTab === 'hero' ? 'btn-primary' : 'btn-outline-secondary'}`}
                                        onClick={() => setHomepageSubTab('hero')}
                                        style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <i className="bi bi-images" /> 1. Hero Carousel Slides ({heroSlides.length})
                                    </button>
                                    <button
                                        type="button"
                                        className={`btn btn-sm ${homepageSubTab === 'collections' ? 'btn-primary' : 'btn-outline-secondary'}`}
                                        onClick={() => setHomepageSubTab('collections')}
                                        style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <i className="bi bi-grid-3x3-gap-fill" /> 2. Collections Order ({categoryOrder.length || categories.length})
                                    </button>
                                    <button
                                        type="button"
                                        className={`btn btn-sm ${homepageSubTab === 'featured' ? 'btn-primary' : 'btn-outline-secondary'}`}
                                        onClick={() => setHomepageSubTab('featured')}
                                        style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <i className="bi bi-stars" /> 3. Featured Products ({featuredProductIds.length})
                                    </button>
                                </div>

                                {/* ── SUB-TAB 1: HERO CAROUSEL SLIDES ── */}
                                {homepageSubTab === 'hero' && (
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
                                            <p style={{ margin: 0, fontSize: '0.9rem', color: '#4B5563' }}>
                                                Select and reorder which products/banners are displayed in the main top Hero Carousel. Customers can click small preview boxes to view that product.
                                            </p>
                                            <div style={{ display: 'flex', gap: '10px' }}>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-primary"
                                                    onClick={openAddSlideModal}
                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
                                                >
                                                    <i className="bi bi-plus-circle" /> Add Slide from Product
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-primary"
                                                    onClick={handleSaveAllHeroSlides}
                                                    disabled={savingHomepage}
                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                                                >
                                                    <i className={`bi ${savingHomepage ? 'bi-arrow-repeat bi-spin' : 'bi-check2-circle'}`} />
                                                    {savingHomepage ? 'Saving...' : 'Save Hero Slides'}
                                                </button>
                                            </div>
                                        </div>

                                        {heroSlides.length === 0 ? (
                                            <div style={{ textAlign: 'center', padding: '40px 20px', background: '#F9FAFB', borderRadius: '12px', border: '1px dashed #D1D5DB' }}>
                                                <i className="bi bi-images" style={{ fontSize: '2rem', color: '#9CA3AF' }} />
                                                <p style={{ margin: '8px 0 16px 0', color: '#6B7280' }}>No hero slides configured. Click below to add a slide.</p>
                                                <button type="button" className="btn btn-sm btn-primary" onClick={openAddSlideModal}>
                                                    <i className="bi bi-plus-circle" /> Add First Slide
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="hero-slides-list">
                                                {heroSlides.map((slide, idx) => (
                                                    <div key={slide.id || idx} className="homepage-slide-card">
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1, minWidth: 0 }}>
                                                            <span className="category-rank-badge" style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                                                                {idx + 1}
                                                            </span>
                                                            <img
                                                                src={formatImageUrl(slide.image)}
                                                                alt={slide.title}
                                                                className="homepage-slide-img"
                                                                onError={(e) => { e.currentTarget.src = '/placeholder-key.svg' }}
                                                            />
                                                            <div style={{ minWidth: 0 }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                                                                    <strong style={{ fontSize: '0.95rem', color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                        {slide.title ? slide.title.replace(/\n/g, ' ') : 'Hero Slide'}
                                                                    </strong>
                                                                    {slide.productId && (
                                                                        <span className="badge badge-light" style={{ border: '1px solid #D1D5DB', fontSize: '0.75rem', fontWeight: 600 }}>
                                                                            Product #{slide.productId}
                                                                        </span>
                                                                    )}
                                                                    <span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', backgroundColor: slide.accent || '#C99738' }} title={`Accent: ${slide.accent}`} />
                                                                </div>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.85rem', color: '#4B5563' }}>
                                                                    <span style={{ fontWeight: 700, color: '#111827' }}>{slide.price}</span>
                                                                    {slide.originalPrice && (
                                                                        <span style={{ textDecoration: 'line-through', color: '#9CA3AF' }}>{slide.originalPrice}</span>
                                                                    )}
                                                                    {slide.discount && (
                                                                        <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>{slide.discount}</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Reorder and Edit Actions */}
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-secondary"
                                                                onClick={() => handleMoveHeroSlide(idx, 'up')}
                                                                disabled={idx === 0}
                                                                title="Move Up"
                                                                style={{ padding: '4px 8px' }}
                                                            >
                                                                <i className="bi bi-arrow-up" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-secondary"
                                                                onClick={() => handleMoveHeroSlide(idx, 'down')}
                                                                disabled={idx === heroSlides.length - 1}
                                                                title="Move Down"
                                                                style={{ padding: '4px 8px' }}
                                                            >
                                                                <i className="bi bi-arrow-down" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-primary"
                                                                onClick={() => openEditSlideModal(slide, idx)}
                                                                title="Edit Slide"
                                                                style={{ padding: '4px 10px', fontWeight: 600 }}
                                                            >
                                                                <i className="bi bi-pencil" /> Edit
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-danger"
                                                                onClick={() => handleRemoveHeroSlide(idx)}
                                                                title="Remove Slide"
                                                                style={{ padding: '4px 8px' }}
                                                            >
                                                                <i className="bi bi-trash" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* ── SUB-TAB 2: COLLECTIONS ORDER ── */}
                                {homepageSubTab === 'collections' && (() => {
                                    const allUniqueCategories = Array.from(new Set([
                                        ...categoryOrder,
                                        ...categories.map(c => c.id || c.name),
                                        ...products.map(p => p.category).filter(Boolean)
                                    ]))
                                    const catCountsMap = new Map()
                                    categories.forEach(c => { if (c.id) catCountsMap.set(c.id.toLowerCase().trim(), c.count || 0) })

                                    return (
                                        <div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
                                                <p style={{ margin: 0, fontSize: '0.9rem', color: '#4B5563' }}>
                                                    Choose which category is shown at the top of the homepage in the <strong>"Shop by Collection"</strong> grid and category tabs. Use the <strong>Top</strong> button to move any collection to #1.
                                                </p>
                                                <div style={{ display: 'flex', gap: '10px' }}>
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-secondary"
                                                        onClick={handleResetCategoryOrder}
                                                    >
                                                        <i className="bi bi-arrow-clockwise" /> Reset A-Z
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-primary"
                                                        onClick={handleSaveCategoryOrder}
                                                        disabled={savingHomepage}
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                                                    >
                                                        <i className={`bi ${savingHomepage ? 'bi-arrow-repeat bi-spin' : 'bi-check2-circle'}`} />
                                                        {savingHomepage ? 'Saving...' : 'Save Category Order'}
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="category-order-list">
                                                {allUniqueCategories.map((catName, idx) => {
                                                    const count = catCountsMap.get(catName.toLowerCase().trim()) || 0
                                                    return (
                                                        <div key={catName} className="category-order-row">
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                                <span className={`category-rank-badge ${idx === 0 ? 'rank-1' : ''}`}>
                                                                    {idx === 0 ? <i className="bi bi-trophy-fill" title="#1 Top Category" /> : `#${idx + 1}`}
                                                                </span>
                                                                <div>
                                                                    <strong style={{ fontSize: '0.95rem', color: '#111827' }}>
                                                                        {catName}
                                                                    </strong>
                                                                    {idx === 0 && (
                                                                        <span className="badge badge-warning ms-2" style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                                                                            Top of Homepage
                                                                        </span>
                                                                    )}
                                                                    <div style={{ fontSize: '0.8rem', color: '#6B7280' }}>
                                                                        {count} products available
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-warning text-dark"
                                                                    onClick={() => handleMoveCategoryToTop(idx)}
                                                                    disabled={idx === 0}
                                                                    title="Make this the #1 Top Category"
                                                                    style={{ fontWeight: 700, fontSize: '0.78rem', padding: '4px 10px' }}
                                                                >
                                                                    <i className="bi bi-arrow-up-circle-fill" /> Top
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-secondary text-dark"
                                                                    onClick={() => handleMoveCategoryToBottom(idx)}
                                                                    disabled={idx === allUniqueCategories.length - 1}
                                                                    title="Move this category to the Bottom"
                                                                    style={{ fontWeight: 700, fontSize: '0.78rem', padding: '4px 10px' }}
                                                                >
                                                                    <i className="bi bi-arrow-down-circle-fill" /> Bottom
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-secondary"
                                                                    onClick={() => handleMoveCategory(idx, 'up')}
                                                                    disabled={idx === 0}
                                                                    title="Move Up"
                                                                    style={{ padding: '4px 8px' }}
                                                                >
                                                                    <i className="bi bi-chevron-up" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-secondary"
                                                                    onClick={() => handleMoveCategory(idx, 'down')}
                                                                    disabled={idx === allUniqueCategories.length - 1}
                                                                    title="Move Down"
                                                                    style={{ padding: '4px 8px' }}
                                                                >
                                                                    <i className="bi bi-chevron-down" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    )
                                })()}

                                {/* ── SUB-TAB 3: FEATURED PRODUCTS ── */}
                                {homepageSubTab === 'featured' && (() => {
                                    const featuredProductsList = featuredProductIds
                                        .map(id => products.find(p => p.id === id))
                                        .filter(Boolean)

                                    const availableToFeature = featuredSearchQuery.trim()
                                        ? products.filter(p =>
                                            !featuredProductIds.includes(p.id) &&
                                            (p.name?.toLowerCase().includes(featuredSearchQuery.toLowerCase()) ||
                                                p.sku?.toLowerCase().includes(featuredSearchQuery.toLowerCase()) ||
                                                p.category?.toLowerCase().includes(featuredSearchQuery.toLowerCase()))
                                        ).slice(0, 8)
                                        : []

                                    return (
                                        <div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
                                                <p style={{ margin: 0, fontSize: '0.9rem', color: '#4B5563' }}>
                                                    Choose your best products to showcase in the homepage <strong>"Featured Products"</strong> section. Pinned products always appear first in the customer catalog.
                                                </p>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-primary"
                                                    onClick={handleSaveFeaturedProducts}
                                                    disabled={savingHomepage}
                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                                                >
                                                    <i className={`bi ${savingHomepage ? 'bi-arrow-repeat bi-spin' : 'bi-check2-circle'}`} />
                                                    {savingHomepage ? 'Saving...' : 'Save Featured Showcase'}
                                                </button>
                                            </div>

                                            {/* Search to add products */}
                                            <div style={{ position: 'relative', marginBottom: '20px', maxWidth: '520px' }}>
                                                <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '6px', color: '#374151' }}>
                                                    <i className="bi bi-plus-circle me-1" /> Add Product to Featured Showcase:
                                                </label>
                                                <div style={{ position: 'relative' }}>
                                                    <input
                                                        type="text"
                                                        className="form-control"
                                                        placeholder="Search product name, SKU or category to feature..."
                                                        value={featuredSearchQuery}
                                                        onChange={e => {
                                                            setFeaturedSearchQuery(e.target.value)
                                                            setShowFeaturedDropdown(true)
                                                        }}
                                                        onFocus={() => setShowFeaturedDropdown(true)}
                                                    />
                                                    <i className="bi bi-search" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: '#9CA3AF' }} />
                                                </div>

                                                {/* Search Dropdown */}
                                                {showFeaturedDropdown && featuredSearchQuery.trim() && (
                                                    <div className="featured-picker-dropdown">
                                                        {availableToFeature.length === 0 ? (
                                                            <div style={{ padding: '12px 16px', color: '#6B7280', fontSize: '0.85rem' }}>
                                                                No matching products found.
                                                            </div>
                                                        ) : (
                                                            availableToFeature.map(prod => (
                                                                <div
                                                                    key={prod.id}
                                                                    className="featured-picker-item"
                                                                    onClick={() => handleAddFeaturedProduct(prod)}
                                                                >
                                                                    <img
                                                                        src={formatImageUrl(prod.image_url)}
                                                                        alt=""
                                                                        width="36"
                                                                        height="36"
                                                                        style={{ objectFit: 'contain', borderRadius: '4px', border: '1px solid #E5E7EB' }}
                                                                        onError={handleAdminImgError}
                                                                    />
                                                                    <div style={{ flex: 1, minWidth: 0 }}>
                                                                        <div style={{ fontWeight: 600, fontSize: '0.88rem', color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                            {prod.name}
                                                                        </div>
                                                                        <div style={{ fontSize: '0.78rem', color: '#6B7280' }}>
                                                                            ₹{prod.price} • {prod.category} {prod.sku && `• SKU: ${prod.sku}`}
                                                                        </div>
                                                                    </div>
                                                                    <span className="badge badge-primary" style={{ fontSize: '0.75rem' }}>
                                                                        + Add
                                                                    </span>
                                                                </div>
                                                            ))
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Featured Products Table */}
                                            {featuredProductsList.length === 0 ? (
                                                <div style={{ textAlign: 'center', padding: '30px 20px', background: '#F9FAFB', borderRadius: '12px', border: '1px dashed #D1D5DB' }}>
                                                    <i className="bi bi-stars" style={{ fontSize: '2rem', color: '#9CA3AF' }} />
                                                    <p style={{ margin: '8px 0 0 0', color: '#6B7280' }}>No products featured yet. Search above or use the star buttons in the Products tab!</p>
                                                </div>
                                            ) : (
                                                <div className="table-responsive">
                                                    <table className="admin-table">
                                                        <thead>
                                                            <tr>
                                                                <th style={{ width: '60px' }}>Rank</th>
                                                                <th>Image</th>
                                                                <th>Name & SKU</th>
                                                                <th>Price</th>
                                                                <th>Category</th>
                                                                <th>Reorder</th>
                                                                <th>Action</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {featuredProductsList.map((prod, idx) => (
                                                                <tr key={prod.id}>
                                                                    <td>
                                                                        <span className={`category-rank-badge ${idx === 0 ? 'rank-1' : ''}`}>
                                                                            {idx + 1}
                                                                        </span>
                                                                    </td>
                                                                    <td>
                                                                        <img
                                                                            src={formatImageUrl(prod.image_url)}
                                                                            alt=""
                                                                            width="40"
                                                                            height="40"
                                                                            style={{ objectFit: 'contain', borderRadius: '4px', border: '1px solid #E5E7EB' }}
                                                                            onError={handleAdminImgError}
                                                                        />
                                                                    </td>
                                                                    <td>
                                                                        <strong>{prod.name}</strong>
                                                                        {prod.sku && (
                                                                            <div style={{ fontSize: '0.75rem', color: '#6B7280', fontFamily: 'monospace' }}>
                                                                                SKU: {prod.sku}
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                    <td>₹{prod.price}</td>
                                                                    <td><span className="badge badge-secondary">{prod.category}</span></td>
                                                                    <td>
                                                                        <div style={{ display: 'flex', gap: '4px' }}>
                                                                            <button
                                                                                type="button"
                                                                                className="btn btn-sm btn-outline-secondary"
                                                                                onClick={() => handleMoveFeaturedProduct(idx, 'up')}
                                                                                disabled={idx === 0}
                                                                                title="Move Up"
                                                                                style={{ padding: '2px 6px' }}
                                                                            >
                                                                                <i className="bi bi-chevron-up" />
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                className="btn btn-sm btn-outline-secondary"
                                                                                onClick={() => handleMoveFeaturedProduct(idx, 'down')}
                                                                                disabled={idx === featuredProductsList.length - 1}
                                                                                title="Move Down"
                                                                                style={{ padding: '2px 6px' }}
                                                                            >
                                                                                <i className="bi bi-chevron-down" />
                                                                            </button>
                                                                        </div>
                                                                    </td>
                                                                    <td>
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-outline-danger"
                                                                            onClick={() => handleRemoveFeaturedProduct(prod.id)}
                                                                            style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                                                                        >
                                                                            <i className="bi bi-x-circle" /> Remove
                                                                        </button>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </div>
                                    )
                                })()}
                            </div>
                        )}

                        {/* ── BULK CATEGORY & SUBCATEGORY EDITOR TAB ── */}
                        {tab === 'bulk' && (
                            <div className="admin-panel">
                                <div className="admin-panel__header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                                    <div>
                                        <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
                                            <i className="bi bi-check2-square" style={{ color: 'var(--primary-color)' }} />
                                            Bulk Category & Subcategory Editor
                                        </h2>
                                        <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: '#6B7280' }}>
                                            Select multiple products across any category and reassign their Category and/or Subcategory in a single click.
                                        </p>
                                    </div>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        <span className="badge badge-secondary" style={{ fontSize: '0.85rem', padding: '6px 12px' }}>
                                            Total Catalog: {products.length} Products
                                        </span>
                                    </div>
                                </div>

                                {/* Filter Controls */}
                                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', background: '#F8FAFC', padding: '16px 20px', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '16px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569' }}>Category:</span>
                                        <select
                                            className="form-control form-control-sm"
                                            style={{ width: '190px', fontWeight: 600 }}
                                            value={bulkFilterCategory}
                                            onChange={e => {
                                                setBulkFilterCategory(e.target.value);
                                                setBulkFilterSubcategory('');
                                            }}
                                        >
                                            <option value="">All Categories ({products.length})</option>
                                            {collectionsTree.map(c => (
                                                <option key={c.category} value={c.category}>{c.category} ({c.count})</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569' }}>Subcategory:</span>
                                        <select
                                            className="form-control form-control-sm"
                                            style={{ width: '220px', fontWeight: 600 }}
                                            value={bulkFilterSubcategory}
                                            onChange={e => setBulkFilterSubcategory(e.target.value)}
                                        >
                                            <option value="">All Subcategories</option>
                                            {allUniqueSubcategories.map(sub => (
                                                <option key={sub} value={sub}>{sub}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            placeholder="Search by name, SKU, or brand..."
                                            value={bulkFilterSearch}
                                            onChange={e => setBulkFilterSearch(e.target.value)}
                                            style={{ paddingLeft: '28px' }}
                                        />
                                        <i className="bi bi-search" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#9CA3AF', fontSize: '0.78rem' }} />
                                        {bulkFilterSearch && (
                                            <button onClick={() => setBulkFilterSearch('')} style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', color: '#9CA3AF', cursor: 'pointer', padding: 0 }}>
                                                <i className="bi bi-x-circle-fill" />
                                            </button>
                                        )}
                                    </div>

                                    {(bulkFilterCategory || bulkFilterSubcategory || bulkFilterSearch) && (
                                        <button
                                            type="button"
                                            className="btn btn-outline-secondary btn-sm"
                                            onClick={() => {
                                                setBulkFilterCategory('');
                                                setBulkFilterSubcategory('');
                                                setBulkFilterSearch('');
                                            }}
                                        >
                                            Reset Filters
                                        </button>
                                    )}
                                </div>

                                {/* Bulk Action Bar */}
                                <div className="bulk-actions-bar" style={{
                                    background: selectedProductIds.size > 0 ? '#1E293B' : '#FFFFFF',
                                    border: selectedProductIds.size > 0 ? '1.5px solid var(--primary-color)' : '1px solid var(--border-color)',
                                    color: selectedProductIds.size > 0 ? '#FFFFFF' : 'var(--text-color)',
                                    boxShadow: selectedProductIds.size > 0 ? '0 8px 24px rgba(0, 0, 0, 0.22)' : '0 6px 20px rgba(0, 0, 0, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)',
                                    transition: 'all 0.2s ease',
                                    marginBottom: '20px'
                                }}>
                                    <div className="bulk-actions-info">
                                        <span className={selectedProductIds.size > 0 ? "bulk-selected-pill" : "badge badge-light"} style={selectedProductIds.size === 0 ? { border: '1px solid #D1D5DB', padding: '5px 10px', fontSize: '0.8rem', fontWeight: 600 } : {}}>
                                            <i className="bi bi-check2-square" style={{ marginRight: '6px' }} />
                                            {selectedProductIds.size > 0 ? `${selectedProductIds.size} Products Selected` : '0 Products Selected'}
                                        </span>
                                        <button
                                            type="button"
                                            className={`btn btn-sm ${selectedProductIds.size > 0 ? 'btn-outline-light' : 'btn-outline-primary'}`}
                                            style={{ fontSize: '0.8rem', padding: '3px 10px' }}
                                            onClick={() => handleSelectAllProducts(bulkFilteredProducts)}
                                        >
                                            <i className="bi bi-check-all" /> {bulkFilteredProducts.length > 0 && bulkFilteredProducts.every(p => selectedProductIds.has(p.id)) ? 'Deselect All' : `Select All Matching (${bulkFilteredProducts.length})`}
                                        </button>
                                    </div>

                                    <div className="bulk-actions-controls">
                                        <span style={{ fontSize: '0.85rem', color: selectedProductIds.size > 0 ? '#CBD5E1' : '#475569', fontWeight: 600 }}>
                                            Category:
                                        </span>
                                        <input
                                            type="text"
                                            list="bulk-tab-cats"
                                            className="bulk-subcat-input"
                                            placeholder="Assign Category..."
                                            value={bulkCategoryInput}
                                            onChange={e => setBulkCategoryInput(e.target.value)}
                                            style={selectedProductIds.size === 0 ? { background: '#F8FAFC', color: '#1E293B', border: '1px solid #CBD5E1' } : {}}
                                        />
                                        <datalist id="bulk-tab-cats">
                                            {allUniqueCategories.map(cat => (
                                                <option key={cat} value={cat} />
                                            ))}
                                        </datalist>

                                        <span style={{ fontSize: '0.85rem', color: selectedProductIds.size > 0 ? '#CBD5E1' : '#475569', fontWeight: 600 }}>
                                            Subcategory:
                                        </span>
                                        <input
                                            type="text"
                                            list="bulk-tab-subcats"
                                            className="bulk-subcat-input"
                                            placeholder="Assign Subcategory..."
                                            value={bulkSubcategoryInput}
                                            onChange={e => setBulkSubcategoryInput(e.target.value)}
                                            style={selectedProductIds.size === 0 ? { background: '#F8FAFC', color: '#1E293B', border: '1px solid #CBD5E1' } : {}}
                                        />
                                        <datalist id="bulk-tab-subcats">
                                            {allUniqueSubcategories.map(sub => (
                                                <option key={sub} value={sub} />
                                            ))}
                                        </datalist>

                                        <button
                                            type="button"
                                            className="btn btn-primary btn-sm"
                                            disabled={bulkLoading || selectedProductIds.size === 0 || (!bulkCategoryInput.trim() && !bulkSubcategoryInput.trim())}
                                            onClick={handleApplyBulkChanges}
                                            style={{ fontWeight: 700 }}
                                        >
                                            <i className="bi bi-arrow-repeat" /> {bulkLoading ? 'Updating...' : `Assign to ${selectedProductIds.size} Selected`}
                                        </button>

                                        {selectedProductIds.size > 0 && (
                                            <button
                                                type="button"
                                                className="btn btn-outline-light btn-sm"
                                                onClick={() => {
                                                    setSelectedProductIds(new Set());
                                                    setBulkCategoryInput('');
                                                    setBulkSubcategoryInput('');
                                                }}
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Filtered Products Table */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                    <span style={{ fontSize: '0.85rem', color: '#64748B' }}>
                                        Showing <strong>{bulkFilteredProducts.length}</strong> products matching filters
                                    </span>
                                </div>

                                <div className="table-responsive">
                                    <table className="admin-table">
                                        <thead>
                                            <tr>
                                                <th style={{ width: '65px', textAlign: 'center' }}>
                                                    <input
                                                        type="checkbox"
                                                        className="admin-checkbox"
                                                        checked={bulkFilteredProducts.length > 0 && bulkFilteredProducts.every(p => selectedProductIds.has(p.id))}
                                                        onChange={() => handleSelectAllProducts(bulkFilteredProducts)}
                                                        title="Select all"
                                                    />
                                                    <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: '#6B7280', marginTop: '2px', fontWeight: 700 }}>SELECT</div>
                                                </th>
                                                <th>ID</th>
                                                <th>Image</th>
                                                <th>Product Name</th>
                                                <th>Current Category</th>
                                                <th>Current Subcategory</th>
                                                <th>Price</th>
                                                <th>Brand</th>
                                                <th>Stock</th>
                                                <th>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {bulkFilteredProducts.length === 0 ? (
                                                <tr>
                                                    <td colSpan="10" style={{ textAlign: 'center', padding: '40px 20px', color: '#6B7280' }}>
                                                        <i className="bi bi-inbox" style={{ fontSize: '2rem', display: 'block', marginBottom: '8px', color: '#D1D5DB' }} />
                                                        No products match the selected filters.
                                                    </td>
                                                </tr>
                                            ) : (
                                                bulkFilteredProducts.map(p => (
                                                    <tr key={p.id} style={{ background: selectedProductIds.has(p.id) ? 'rgba(184, 132, 36, 0.08)' : undefined }}>
                                                        <td style={{ textAlign: 'center' }}>
                                                            <input
                                                                type="checkbox"
                                                                className="admin-checkbox"
                                                                checked={selectedProductIds.has(p.id)}
                                                                onChange={() => toggleSelectProduct(p.id)}
                                                            />
                                                        </td>
                                                        <td>{p.id}</td>
                                                        <td>
                                                            <img
                                                                src={formatImageUrl(p.image_url)}
                                                                alt=""
                                                                width="40"
                                                                height="40"
                                                                loading="lazy"
                                                                decoding="async"
                                                                referrerPolicy="no-referrer"
                                                                onError={handleAdminImgError}
                                                                style={{ objectFit: 'contain', borderRadius: '4px', border: '1px solid #E5E7EB', backgroundColor: '#F9FAFB' }}
                                                            />
                                                        </td>
                                                        <td>
                                                            <strong>{p.name}</strong>
                                                            {p.sku && (
                                                                <div style={{ fontSize: '0.75rem', color: '#6B7280', fontFamily: 'monospace', marginTop: '2px' }}>
                                                                    SKU: {p.sku}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td><span className="badge badge-secondary">{p.category}</span></td>
                                                        <td>
                                                            {p.subcategory ? (
                                                                <span className="badge badge-light" style={{ border: '1px solid #D1D5DB', fontSize: '0.75rem', fontWeight: 600 }}>
                                                                    {p.subcategory}
                                                                </span>
                                                            ) : (
                                                                <span style={{ color: '#9CA3AF' }}>Unassigned</span>
                                                            )}
                                                        </td>
                                                        <td>₹{p.price}</td>
                                                        <td>{p.brand || '-'}</td>
                                                        <td>
                                                            {p.in_stock !== false ? (
                                                                <span className="badge" style={{ backgroundColor: '#D1FAE5', color: '#065F46', border: '1px solid #A7F3D0', fontSize: '0.75rem', fontWeight: 700, padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                    <i className="bi bi-check-circle-fill" /> In Stock
                                                                </span>
                                                            ) : (
                                                                <span className="badge" style={{ backgroundColor: '#FEE2E2', color: '#991B1B', border: '1px solid #FECACA', fontSize: '0.75rem', fontWeight: 700, padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                    <i className="bi bi-x-circle-fill" /> Out of Stock
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td>
                                                            <button className="btn btn-sm btn-outline-primary" onClick={() => openProductModal(p)} style={{ marginRight: 8 }}>
                                                                <i className="bi bi-pencil" /> Edit
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* ── ORDERS TAB ── */}
                        {tab === 'orders' && (() => {
                            const pendingOrders = orders.filter(o => o.status === 'pending_verification' || o.status === 'pending');
                            const readyOrders = orders.filter(o => o.status === 'processing' || o.status === 'confirmed');
                            const dispatchedOrders = orders.filter(o => o.status === 'dispatched');
                            const deliveredOrders = orders.filter(o => o.status === 'delivered');
                            const cancelledOrders = orders.filter(o => o.status === 'cancelled');

                            const displayedOrders = orders.filter(o => {
                                if (orderFilter === 'pending' && o.status !== 'pending_verification' && o.status !== 'pending') return false;
                                if (orderFilter === 'ready' && o.status !== 'processing' && o.status !== 'confirmed') return false;
                                if (orderFilter === 'dispatched' && o.status !== 'dispatched') return false;
                                if (orderFilter === 'delivered' && o.status !== 'delivered') return false;
                                if (orderFilter === 'cancelled' && o.status !== 'cancelled') return false;

                                if (orderSearchQuery.trim()) {
                                    const q = orderSearchQuery.toLowerCase().trim();
                                    const ship = typeof o.shipping_address === 'string' ? JSON.parse(o.shipping_address) : (o.shipping_address || {});
                                    const str = `${o.order_number || ''} ${o.customer_phone || ''} ${ship.phone || ''} ${o.customer_shop_name || ''} ${ship.shopName || ''} ${ship.firstName || ''} ${ship.lastName || ''} ${o.tracking_number || ''} ${o.utr_number || ''}`.toLowerCase();
                                    if (!str.includes(q)) return false;
                                }
                                return true;
                            });

                            return (
                                <div className="admin-panel" id="admin-orders-panel">
                                    {/* Panel Header & Order Tools */}
                                    <div className="admin-panel__header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' }}>
                                        <div>
                                            <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <i className="bi bi-box-seam-fill" style={{ color: '#D97706' }} />
                                                Customer Orders ({orders.length})
                                            </h2>
                                            <p style={{ margin: '4px 0 0', color: '#6B7280', fontSize: '0.875rem' }}>
                                                Manage verification, S.N.T shipping labels, DTDC / Maruti courier dispatch, and in-website billing.
                                            </p>
                                        </div>

                                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                                            <button
                                                type="button"
                                                className="btn btn-outline-secondary btn-sm"
                                                onClick={loadOrders}
                                                disabled={loading}
                                                title="Refresh orders from database"
                                            >
                                                <i className="bi bi-arrow-clockwise" /> Refresh
                                            </button>

                                            <button
                                                type="button"
                                                className="btn btn-sm"
                                                style={{ background: '#059669', color: '#FFFFFF', fontWeight: 700, padding: '8px 14px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                                onClick={() => {
                                                    if (orders.length > 0) openBillModal(orders[0]);
                                                    else alert('No orders found to generate challan.');
                                                }}
                                                title="Generate & Print Delivery Challan"
                                            >
                                                <i className="bi bi-file-earmark-text" />
                                                Delivery Challan
                                            </button>

                                            <button
                                                type="button"
                                                className="btn btn-sm"
                                                style={{ background: '#1E40AF', color: '#FFFFFF', fontWeight: 700, padding: '8px 14px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                                onClick={() => {
                                                    if (orders.length > 0) openTaxInvoiceModal(orders[0]);
                                                    else alert('No orders found to generate tax invoice.');
                                                }}
                                                title="Generate & Edit Tally-Style Tax Invoice"
                                            >
                                                <i className="bi bi-file-earmark-spreadsheet" />
                                                Tax Invoice (Tally)
                                            </button>
                                        </div>
                                    </div>

                                    {/* Search & Filter Bar */}
                                    <div className="admin-orders-toolbar">
                                        {/* Status Filter Pills */}
                                        <div className="admin-orders-filter-pills">
                                            {[
                                                { id: 'all', label: `All (${orders.length})` },
                                                { id: 'pending', label: `⏳ Pending (${pendingOrders.length})` },
                                                { id: 'ready', label: `⚙️ Ready (${readyOrders.length})` },
                                                { id: 'dispatched', label: `🚚 Dispatched (${dispatchedOrders.length})` },
                                                { id: 'delivered', label: `✅ Delivered (${deliveredOrders.length})` },
                                                { id: 'cancelled', label: `❌ Cancelled (${cancelledOrders.length})` }
                                            ].map(filter => (
                                                <button
                                                    key={filter.id}
                                                    type="button"
                                                    onClick={() => setOrderFilter(filter.id)}
                                                    className={`order-filter-pill ${orderFilter === filter.id ? 'active' : ''}`}
                                                >
                                                    {filter.label}
                                                </button>
                                            ))}
                                        </div>

                                        {/* Search Input */}
                                        <div className="admin-orders-search">
                                            <input
                                                type="text"
                                                className="form-control form-control-sm"
                                                placeholder="Search Order #, phone, shop, UTR..."
                                                value={orderSearchQuery}
                                                onChange={(e) => setOrderSearchQuery(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    {/* Desktop Orders Table */}
                                    <div className="table-responsive admin-orders-desktop-table">
                                        <table className="admin-table">
                                            <thead>
                                                <tr>
                                                    <th>Order Number</th>
                                                    <th>Customer & Phone</th>
                                                    <th>Total</th>
                                                    <th>Payment & UTR</th>
                                                    <th>Shipping & Courier</th>
                                                    <th>Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {displayedOrders.length === 0 ? (
                                                    <tr>
                                                        <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: '#9CA3AF' }}>
                                                            <i className="bi bi-inbox" style={{ fontSize: '2rem', display: 'block', marginBottom: '8px' }} />
                                                            No orders found matching the filter.
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    displayedOrders.map(o => {
                                                        const shipping = typeof o.shipping_address === 'string' ? JSON.parse(o.shipping_address) : (o.shipping_address || {});
                                                        const customerName = o.customer_shop_name || shipping.shopName || shipping.name || `${shipping.firstName || ''} ${shipping.lastName || ''}`.trim() || 'Guest';
                                                        const customerPhone = o.customer_phone || shipping.phone || '';
                                                        const customerCity = o.customer_city || shipping.city || '';

                                                        return (
                                                            <tr key={o.id}>
                                                                {/* Order Number & Date */}
                                                                <td>
                                                                    <strong style={{ fontFamily: 'monospace', color: '#111827', fontSize: '0.9375rem' }}>
                                                                        {o.order_number}
                                                                    </strong>
                                                                    <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: '2px' }}>
                                                                        {new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                                                    </div>
                                                                </td>

                                                                {/* Customer Details */}
                                                                <td>
                                                                    <div style={{ fontWeight: 700, color: '#1F2937' }}>
                                                                        {customerName}
                                                                    </div>
                                                                    {customerPhone && (
                                                                        <div style={{ fontSize: '0.8125rem', color: '#4B5563' }}>
                                                                            <i className="bi bi-telephone-fill" style={{ fontSize: '0.75rem', marginRight: '4px', color: '#D97706' }} />
                                                                            +91 {customerPhone}
                                                                        </div>
                                                                    )}
                                                                    {customerCity && (
                                                                        <div style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>
                                                                            {customerCity}
                                                                        </div>
                                                                    )}
                                                                </td>

                                                                {/* Total */}
                                                                <td>
                                                                    <strong style={{ color: '#B45309', fontSize: '0.95rem' }}>
                                                                        ₹{o.total}
                                                                    </strong>
                                                                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                                                                        {(!o.payment_method || o.payment_method.toLowerCase().includes('whatsapp')) ? 'UPI' : o.payment_method}
                                                                    </div>
                                                                </td>

                                                                {/* Payment & Status */}
                                                                <td>
                                                                    {(o.status === 'pending_verification' || o.status === 'pending') ? (
                                                                        <div>
                                                                            <span style={{ background: '#FEF3C7', color: '#92400E', fontSize: '0.75rem', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', display: 'inline-block', marginBottom: '4px' }}>
                                                                                ⏳ Pending Verification
                                                                            </span>
                                                                            {o.utr_number && (
                                                                                <div style={{ fontSize: '0.75rem', color: '#1F2937' }}>
                                                                                    UTR: <code>{o.utr_number}</code>
                                                                                </div>
                                                                            )}
                                                                            <button
                                                                                type="button"
                                                                                className="btn btn-sm"
                                                                                style={{ background: '#059669', color: '#FFFFFF', padding: '3px 8px', fontSize: '0.75rem', fontWeight: 700, borderRadius: '4px', marginTop: '4px', display: 'block' }}
                                                                                onClick={() => handleApprovePayment(o.id)}
                                                                            >
                                                                                <i className="bi bi-check-lg" /> Approve
                                                                            </button>
                                                                        </div>
                                                                    ) : (
                                                                        <div>
                                                                            <span style={{ background: '#E0F2FE', color: '#0369A1', fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '4px', display: 'inline-block' }}>
                                                                                ✓ {o.status?.toUpperCase()}
                                                                            </span>
                                                                            {o.utr_number && (
                                                                                <div style={{ fontSize: '0.72rem', color: '#6B7280', marginTop: '2px' }}>
                                                                                    UTR: {o.utr_number}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </td>

                                                                {/* Shipping & Courier */}
                                                                <td>
                                                                    {o.tracking_number ? (
                                                                        <div>
                                                                            <span style={{ background: '#FFFBEB', border: '1px solid #FCD34D', color: '#78350F', fontSize: '0.75rem', fontWeight: 800, padding: '2px 6px', borderRadius: '4px' }}>
                                                                                {o.courier_name || 'Courier'}
                                                                            </span>
                                                                            <div style={{ fontSize: '0.8125rem', fontFamily: 'monospace', fontWeight: 700, color: '#111827', marginTop: '3px' }}>
                                                                                {o.tracking_number}
                                                                            </div>
                                                                            {o.status === 'dispatched' && (
                                                                                <button
                                                                                    type="button"
                                                                                    className="btn btn-link btn-sm"
                                                                                    style={{ padding: 0, fontSize: '0.75rem', color: '#059669', fontWeight: 700, textDecoration: 'none', display: 'block', marginTop: '2px' }}
                                                                                    onClick={() => handleMarkDelivered(o.id)}
                                                                                >
                                                                                    ✓ Mark Delivered
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    ) : (
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-outline-warning"
                                                                            style={{ padding: '3px 8px', fontSize: '0.75rem', fontWeight: 700 }}
                                                                            onClick={() => openDispatchModal(o)}
                                                                        >
                                                                            <i className="bi bi-truck" /> Dispatch
                                                                        </button>
                                                                    )}
                                                                </td>

                                                                {/* Actions */}
                                                                <td>
                                                                    <div className="admin-icon-actions">
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-warning admin-icon-btn"
                                                                            onClick={() => openEditPortal(o)}
                                                                            data-tooltip="Edit Portal (Bill & Label)"
                                                                            title="Edit Portal (Bill & Label)"
                                                                            aria-label="Edit Portal"
                                                                        >
                                                                            <i className="bi bi-pencil-square" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm admin-icon-btn admin-icon-btn--whatsapp"
                                                                            onClick={() => handleWhatsAppOrder(o)}
                                                                            data-tooltip="WhatsApp Customer"
                                                                            title="WhatsApp Customer"
                                                                            aria-label="WhatsApp Customer"
                                                                        >
                                                                            <i className="bi bi-whatsapp" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-outline-dark admin-icon-btn"
                                                                            onClick={() => openPrintLabelModal(o)}
                                                                            data-tooltip="Shipping Label"
                                                                            title="Shipping Label"
                                                                            aria-label="Shipping Label"
                                                                        >
                                                                            <i className="bi bi-printer" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-outline-success admin-icon-btn"
                                                                            onClick={() => openBillModal(o)}
                                                                            data-tooltip="Delivery Challan"
                                                                            title="Delivery Challan"
                                                                            aria-label="Delivery Challan"
                                                                        >
                                                                            <i className="bi bi-file-earmark-text" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-outline-primary admin-icon-btn"
                                                                            onClick={() => openTaxInvoiceModal(o)}
                                                                            data-tooltip="Tax Invoice"
                                                                            title="Tax Invoice"
                                                                            aria-label="Tax Invoice"
                                                                        >
                                                                            <i className="bi bi-file-earmark-spreadsheet" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-primary admin-icon-btn"
                                                                            onClick={() => openOrderModal(o.id)}
                                                                            data-tooltip="Manage Order"
                                                                            title="Manage Order"
                                                                            aria-label="Manage Order"
                                                                        >
                                                                            <i className="bi bi-gear" />
                                                                        </button>
                                                                        {o.status !== 'cancelled' ? (
                                                                            <button
                                                                                type="button"
                                                                                className="btn btn-sm btn-outline-danger admin-icon-btn"
                                                                                onClick={() => handleCancelOrder(o)}
                                                                                data-tooltip="Reject / Cancel"
                                                                                title="Reject / Cancel Order"
                                                                                aria-label="Reject Order"
                                                                            >
                                                                                <i className="bi bi-x-circle" />
                                                                            </button>
                                                                        ) : (
                                                                            <span
                                                                                className="admin-icon-btn admin-icon-btn--cancelled"
                                                                                data-tooltip="Cancelled"
                                                                                title="Order Cancelled"
                                                                            >
                                                                                <i className="bi bi-slash-circle" />
                                                                            </span>
                                                                        )}
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-outline-danger admin-icon-btn"
                                                                            onClick={() => handleDeleteOrder(o)}
                                                                            data-tooltip="Delete Order"
                                                                            title="Permanently Delete Order"
                                                                            aria-label="Delete Order"
                                                                        >
                                                                            <i className="bi bi-trash" />
                                                                        </button>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Mobile Orders Cards View */}
                                    <div className="admin-orders-mobile-cards">
                                        {displayedOrders.length === 0 ? (
                                            <div style={{ textAlign: 'center', padding: '36px 16px', background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E5E7EB', color: '#9CA3AF' }}>
                                                <i className="bi bi-inbox" style={{ fontSize: '2.5rem', display: 'block', marginBottom: '8px' }} />
                                                No orders found matching the filter.
                                            </div>
                                        ) : (
                                            displayedOrders.map(o => {
                                                const shipping = typeof o.shipping_address === 'string' ? JSON.parse(o.shipping_address) : (o.shipping_address || {});
                                                const customerName = o.customer_shop_name || shipping.shopName || shipping.name || `${shipping.firstName || ''} ${shipping.lastName || ''}`.trim() || 'Guest Customer';
                                                const customerPhone = o.customer_phone || shipping.phone || '';
                                                const customerCity = o.customer_city || shipping.city || '';
                                                const customerState = o.customer_state || shipping.state || '';
                                                const customerPincode = o.customer_pincode || shipping.pincode || '';
                                                const isPendingPayment = o.status === 'pending_verification' || o.status === 'pending';

                                                return (
                                                    <div key={`mobile-card-${o.id}`} className="admin-order-card">
                                                        {/* Top Row: Order # & Status Badge */}
                                                        <div className="admin-order-card__header">
                                                            <div>
                                                                <div className="admin-order-card__num">
                                                                    #{o.order_number}
                                                                </div>
                                                                <div className="admin-order-card__date">
                                                                    {new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                                                </div>
                                                            </div>
                                                            <div style={{ textAlign: 'right' }}>
                                                                <div className="admin-order-card__price">
                                                                    ₹{o.total}
                                                                </div>
                                                                <span className={`admin-order-card__status status-${o.status || 'pending'}`}>
                                                                    {isPendingPayment ? '⏳ Pending Approval' : (o.status === 'dispatched' ? '🚚 Dispatched' : (o.status === 'delivered' ? '✓ Delivered' : (o.status === 'cancelled' ? '✕ Cancelled' : '✓ Confirmed')))}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {/* Customer Info Box */}
                                                        <div className="admin-order-card__customer">
                                                            <div className="admin-order-card__customer-name">
                                                                <i className="bi bi-shop" style={{ color: '#D97706', marginRight: '6px' }} />
                                                                <strong>{customerName}</strong>
                                                            </div>
                                                            {(customerCity || customerState || customerPincode) && (
                                                                <div className="admin-order-card__customer-loc">
                                                                    <i className="bi bi-geo-alt" style={{ marginRight: '4px', color: '#6B7280' }} />
                                                                    {[customerCity, customerState, customerPincode].filter(Boolean).join(', ')}
                                                                </div>
                                                            )}
                                                            {customerPhone && (
                                                                <div className="admin-order-card__customer-phone">
                                                                    <a href={`tel:+91${customerPhone}`} className="admin-card-phone-link">
                                                                        <i className="bi bi-telephone-fill" /> +91 {customerPhone}
                                                                    </a>
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-xs"
                                                                        style={{ background: '#25D366', color: '#FFFFFF', padding: '3px 8px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                                                        onClick={() => handleWhatsAppOrder(o)}
                                                                        title="WhatsApp Customer"
                                                                    >
                                                                        <i className="bi bi-whatsapp" /> WhatsApp
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* Payment & UTR Verification Row */}
                                                        <div className="admin-order-card__meta-row">
                                                            <div className="meta-col">
                                                                <span className="meta-lbl">Payment Mode</span>
                                                                <span className="meta-val">UPI</span>
                                                                {o.utr_number && (
                                                                    <div style={{ fontSize: '0.75rem', marginTop: '2px' }}>
                                                                        UTR: <code style={{ fontWeight: 800 }}>{o.utr_number}</code>
                                                                    </div>
                                                                )}
                                                                {isPendingPayment && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-sm btn-success"
                                                                        style={{ marginTop: '6px', padding: '4px 10px', fontSize: '0.78rem', fontWeight: 800, borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                                                        onClick={() => handleApprovePayment(o.id)}
                                                                    >
                                                                        <i className="bi bi-check-lg" /> Approve Payment
                                                                    </button>
                                                                )}
                                                            </div>

                                                            <div className="meta-col">
                                                                <span className="meta-lbl">Shipping / Courier</span>
                                                                {o.tracking_number ? (
                                                                    <div>
                                                                        <span className="courier-badge">{o.courier_name || 'Courier'}</span>
                                                                        <div style={{ fontFamily: 'monospace', fontSize: '0.82rem', fontWeight: 800, marginTop: '3px' }}>
                                                                            {o.tracking_number}
                                                                        </div>
                                                                        {o.status === 'dispatched' && (
                                                                            <button
                                                                                type="button"
                                                                                className="btn btn-link btn-sm"
                                                                                style={{ padding: 0, fontSize: '0.78rem', color: '#059669', fontWeight: 800, textDecoration: 'none', marginTop: '2px', display: 'block' }}
                                                                                onClick={() => handleMarkDelivered(o.id)}
                                                                            >
                                                                                ✓ Mark Delivered
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-sm btn-outline-warning"
                                                                        style={{ marginTop: '4px', padding: '4px 10px', fontSize: '0.78rem', fontWeight: 800, borderRadius: '6px' }}
                                                                        onClick={() => openDispatchModal(o)}
                                                                    >
                                                                        <i className="bi bi-truck" /> Dispatch
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Action Buttons Grid */}
                                                        <div className="admin-order-card__actions">
                                                            {/* Primary Row */}
                                                            <div className="actions-primary-grid">
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-warning action-btn-portal"
                                                                    onClick={() => openEditPortal(o)}
                                                                    title="Edit Customer Details & Prices (Tally Portal)"
                                                                >
                                                                    <i className="bi bi-pencil-square" /> Edit Portal
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-primary action-btn-manage"
                                                                    onClick={() => openOrderModal(o.id)}
                                                                >
                                                                    <i className="bi bi-gear" /> Manage
                                                                </button>
                                                            </div>

                                                            {/* Document Row */}
                                                            <div className="actions-docs-grid">
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-success"
                                                                    onClick={() => openBillModal(o)}
                                                                    title="Delivery Challan"
                                                                >
                                                                    <i className="bi bi-file-earmark-text" /> Challan
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-dark"
                                                                    onClick={() => openPrintLabelModal(o)}
                                                                    title="Shipping Label"
                                                                >
                                                                    <i className="bi bi-printer" /> Label
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-primary"
                                                                    onClick={() => openTaxInvoiceModal(o)}
                                                                    title="Tax Invoice (Tally)"
                                                                >
                                                                    <i className="bi bi-file-earmark-spreadsheet" /> Invoice
                                                                </button>
                                                            </div>

                                                            {/* Danger Row */}
                                                            <div className="actions-danger-row">
                                                                {o.status !== 'cancelled' ? (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-sm btn-outline-danger"
                                                                        style={{ fontSize: '0.75rem', padding: '3px 8px', fontWeight: 700 }}
                                                                        onClick={() => handleCancelOrder(o)}
                                                                    >
                                                                        <i className="bi bi-x-circle" /> Reject Order
                                                                    </button>
                                                                ) : (
                                                                    <span style={{ fontSize: '0.75rem', color: '#DC2626', fontWeight: 800 }}>Cancelled</span>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-sm btn-outline-danger"
                                                                    style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                                                                    onClick={() => handleDeleteOrder(o)}
                                                                    title="Permanently Delete"
                                                                >
                                                                    <i className="bi bi-trash" /> Delete
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            );
                        })()}


                    </>
                )}
            </div>

            {/* ── PRODUCT MODAL ── */}
            {showProductModal && createPortal(
                <div
                    className="admin-modal-overlay"
                    onClick={(e) => { if (e.target === e.currentTarget) setShowProductModal(false) }}
                >
                    <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="admin-modal__head">
                            <h3>{editingProductId ? 'Edit Product' : 'Add New Product'}</h3>
                            <button className="close-btn" onClick={() => setShowProductModal(false)}><i className="bi bi-x-lg" /></button>
                        </div>
                        <form className="admin-modal__body" onSubmit={handleProductSubmit}>
                            <div className="form-group mb-3">
                                <label>Product Name</label>
                                <input type="text" className="form-control" name="name" value={productForm.name || ''} onChange={e => setProductForm({ ...productForm, name: e.target.value })} required />
                            </div>
                            <div className="form-row mb-3" style={{ display: 'flex', gap: 15 }}>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Price (₹)</label>
                                    <input type="number" className="form-control" name="price" value={productForm.price || ''} onChange={e => setProductForm({ ...productForm, price: Number(e.target.value) })} required />
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Original Price (₹)</label>
                                    <input type="number" className="form-control" name="original_price" value={productForm.original_price || ''} onChange={e => setProductForm({ ...productForm, original_price: Number(e.target.value) })} />
                                </div>
                            </div>
                            <div className="form-row mb-3" style={{ display: 'flex', gap: 15, alignItems: 'flex-start' }}>
                                <div className="form-group" style={{ flex: 1.2 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                        <label style={{ margin: 0, fontWeight: '600', fontSize: '0.9rem' }}>SKU (Stock Keeping Unit)</label>
                                        <button
                                            type="button"
                                            onClick={handleAutoGenerateSku}
                                            style={{ background: 'none', border: 'none', color: 'var(--cta-dark)', fontSize: '0.72rem', fontWeight: '700', cursor: 'pointer', padding: 0 }}
                                            title="Generate SKU based on category"
                                        >
                                            <i className="bi bi-magic" /> Auto-Gen
                                        </button>
                                    </div>
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="e.g. SMN-WAT-0001"
                                        name="sku"
                                        value={productForm.sku || ''}
                                        onChange={e => setProductForm({ ...productForm, sku: e.target.value })}
                                        style={{ fontFamily: 'monospace', fontWeight: '700', letterSpacing: '0.5px' }}
                                    />
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label style={{ marginBottom: '6px' }}>Category</label>
                                    <input type="text" list="admin-categories" className="form-control" value={productForm.category || ''} onChange={e => setProductForm({ ...productForm, category: e.target.value })} placeholder="Select or type new..." />
                                    <datalist id="admin-categories">
                                        {categories.map(c => (
                                            <option key={c.id} value={c.id}>{c.name}</option>
                                        ))}
                                    </datalist>
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label style={{ marginBottom: '6px' }}>Subcategory</label>
                                    <input
                                        type="text"
                                        list="admin-subcategories"
                                        className="form-control"
                                        value={productForm.subcategory || ''}
                                        onChange={e => setProductForm({ ...productForm, subcategory: e.target.value })}
                                        placeholder="Select or enter subcategory..."
                                    />
                                    <datalist id="admin-subcategories">
                                        {availableSubcategories.map((sub, i) => (
                                            <option key={i} value={sub} />
                                        ))}
                                    </datalist>
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label style={{ marginBottom: '6px' }}>Brand</label>
                                    <input type="text" className="form-control" name="brand" value={productForm.brand || ''} onChange={e => setProductForm({ ...productForm, brand: e.target.value })} />
                                </div>
                            </div>
                            <div className="form-row mb-3" style={{ display: 'flex', gap: 15 }}>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Badge</label>
                                    <input type="text" className="form-control" placeholder="e.g. Best Seller" name="badge" value={productForm.badge || ''} onChange={e => setProductForm({ ...productForm, badge: e.target.value })} />
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Colors (comma separated)</label>
                                    <input type="text" className="form-control" placeholder="Black, White, Blue" name="colors" value={productForm.colors || ''} onChange={e => setProductForm({ ...productForm, colors: e.target.value })} />
                                </div>
                            </div>
                            <div className="form-row mb-3" style={{ display: 'flex', gap: 15 }}>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Rating (0-5)</label>
                                    <input type="number" step="0.1" className="form-control" name="rating" value={productForm.rating || ''} onChange={e => setProductForm({ ...productForm, rating: Number(e.target.value) })} />
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Review Count</label>
                                    <input type="number" className="form-control" name="review_count" value={productForm.review_count || ''} onChange={e => setProductForm({ ...productForm, review_count: Number(e.target.value) })} />
                                </div>
                            </div>
                            {/* ── Product Gallery (Direct Gallery Upload — Stored in Neon DB) ── */}
                            <div style={{ backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '16px', padding: '20px', marginBottom: '24px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
                                    <div>
                                        <label style={{ margin: 0, fontWeight: '800', color: '#111827', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <i className="bi bi-images" style={{ color: 'var(--cta)', fontSize: '1.2rem' }} />
                                            Product Gallery (Direct Gallery Upload)
                                        </label>
                                        <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#6B7280' }}>
                                            Upload photos directly from your device gallery. Auto-optimized & stored in Neon DB.
                                        </p>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '0.8rem', fontWeight: '700', backgroundColor: '#EFF6FF', color: '#1D4ED8', padding: '4px 12px', borderRadius: '20px' }}>
                                            {[productForm.image_url, productForm.image2, productForm.image3, productForm.image4, productForm.image5, productForm.image6].filter(Boolean).length} / 6 Images
                                        </span>
                                        {/* Bulk Upload Button */}
                                        <input
                                            type="file"
                                            id="admin-bulk-file-input"
                                            accept="image/*"
                                            multiple
                                            style={{ display: 'none' }}
                                            onChange={handleBulkImageUpload}
                                        />
                                        <button
                                            type="button"
                                            className="btn btn-primary"
                                            onClick={() => document.getElementById('admin-bulk-file-input').click()}
                                            disabled={uploadingSlot === 'bulk'}
                                            style={{
                                                padding: '6px 14px',
                                                fontSize: '0.825rem',
                                                fontWeight: '700',
                                                borderRadius: '8px',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '6px'
                                            }}
                                        >
                                            <i className={`bi ${uploadingSlot === 'bulk' ? 'bi-arrow-repeat bi-spin' : 'bi-cloud-upload-fill'}`} />
                                            {uploadingSlot === 'bulk' ? (bulkProgress || 'Uploading...') : 'Bulk Upload from Gallery'}
                                        </button>
                                    </div>
                                </div>

                                {/* Slots Grid: Slot 1 is Primary Cover, Slots 2-6 are Extra Angles */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '14px' }}>
                                    {[
                                        { num: 1, key: 'image_url', label: '1. Primary Cover', required: true, isCover: true },
                                        { num: 2, key: 'image2', label: '2. Angle / Detail 2' },
                                        { num: 3, key: 'image3', label: '3. Angle / Detail 3' },
                                        { num: 4, key: 'image4', label: '4. Angle / Detail 4' },
                                        { num: 5, key: 'image5', label: '5. Angle / Detail 5' },
                                        { num: 6, key: 'image6', label: '6. Angle / Detail 6' },
                                    ].map(slot => {
                                        const val = productForm[slot.key];
                                        const hasVal = Boolean(val && String(val).trim());
                                        const isDataUrl = hasVal && String(val).startsWith('data:image/');
                                        const isUploading = uploadingSlot === slot.key;

                                        return (
                                            <div
                                                key={slot.key}
                                                style={{
                                                    backgroundColor: '#FFFFFF',
                                                    border: slot.isCover ? '2px solid var(--cta)' : '1px solid #E5E7EB',
                                                    borderRadius: '12px',
                                                    padding: '12px',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '8px',
                                                    position: 'relative'
                                                }}
                                            >
                                                {/* Slot Header */}
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <span style={{ fontSize: '0.8rem', fontWeight: '700', color: slot.isCover ? 'var(--cta-dark)' : '#374151' }}>
                                                        {slot.label} {slot.required && <span style={{ color: '#DC2626' }}>*</span>}
                                                    </span>
                                                    {slot.isCover && (
                                                        <span style={{ fontSize: '0.65rem', fontWeight: '800', backgroundColor: 'var(--cta)', color: '#FFF', padding: '1px 6px', borderRadius: '6px', textTransform: 'uppercase' }}>
                                                            Cover
                                                        </span>
                                                    )}


                                                </div>

                                                {/* Hidden Native File Input */}
                                                <input
                                                    type="file"
                                                    id={`file-input-${slot.key}`}
                                                    accept="image/*"
                                                    style={{ display: 'none' }}
                                                    onChange={e => handleSingleImageUpload(slot.key, e)}
                                                />

                                                {/* If Image Exists */}
                                                {hasVal ? (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                        <div style={{
                                                            width: '100%',
                                                            height: '120px',
                                                            borderRadius: '8px',
                                                            overflow: 'hidden',
                                                            border: '1px solid #E5E7EB',
                                                            backgroundColor: '#F9FAFB',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            position: 'relative'
                                                        }}>
                                                            <img
                                                                src={formatImageUrl(val)}
                                                                alt={slot.label}
                                                                loading="lazy"
                                                                referrerPolicy="no-referrer"
                                                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                                                onError={handleAdminImgError}
                                                            />
                                                            {isDataUrl && (
                                                                <span style={{
                                                                    position: 'absolute',
                                                                    bottom: '4px',
                                                                    right: '4px',
                                                                    backgroundColor: 'rgba(0,0,0,0.65)',
                                                                    color: '#FFF',
                                                                    fontSize: '0.65rem',
                                                                    padding: '1px 5px',
                                                                    borderRadius: '4px'
                                                                }}>
                                                                    {formatFileSize(getDataUrlSize(val))}
                                                                </span>
                                                            )}


                                                        </div>

                                                        {/* Action Buttons */}
                                                        <div style={{ display: 'flex', gap: '6px' }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => document.getElementById(`file-input-${slot.key}`).click()}
                                                                className="btn btn-outline-primary"
                                                                style={{ flex: 1, padding: '4px 8px', fontSize: '0.75rem', borderRadius: '6px', justifyContent: 'center' }}
                                                                title="Choose another image from your gallery"
                                                            >
                                                                <i className="bi bi-camera" /> Change
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveSlotImage(slot.key)}
                                                                style={{
                                                                    padding: '4px 10px',
                                                                    fontSize: '0.75rem',
                                                                    borderRadius: '6px',
                                                                    backgroundColor: '#FEE2E2',
                                                                    color: '#DC2626',
                                                                    border: '1px solid #FCA5A5',
                                                                    cursor: 'pointer'
                                                                }}
                                                                title="Remove this image"
                                                            >
                                                                <i className="bi bi-trash" />
                                                            </button>
                                                        </div>

                                                        {/* Small URL Toggle */}
                                                        <div style={{ marginTop: '2px' }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleUrlInput(slot.key)}
                                                                style={{ background: 'none', border: 'none', padding: 0, fontSize: '0.7rem', color: '#6B7280', textDecoration: 'underline', cursor: 'pointer' }}
                                                            >
                                                                {showUrlInputs[slot.key] ? 'Hide URL details' : 'View/Edit URL'}
                                                            </button>
                                                            {showUrlInputs[slot.key] && (
                                                                <input
                                                                    type="text"
                                                                    className="form-control"
                                                                    style={{ fontSize: '0.75rem', marginTop: '4px', padding: '4px 8px' }}
                                                                    value={val}
                                                                    onChange={e => setProductForm({ ...productForm, [slot.key]: e.target.value })}
                                                                />
                                                            )}


                                                        </div>
                                                    </div>
                                                ) : (
                                                    /* Empty Slot: Upload from Gallery Drop Area */
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                        <div
                                                            onClick={() => document.getElementById(`file-input-${slot.key}`).click()}
                                                            style={{
                                                                border: '2px dashed #D1D5DB',
                                                                borderRadius: '8px',
                                                                padding: '16px 8px',
                                                                textAlign: 'center',
                                                                cursor: 'pointer',
                                                                backgroundColor: '#FAFAFA',
                                                                minHeight: '120px',
                                                                display: 'flex',
                                                                flexDirection: 'column',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                gap: '6px',
                                                                transition: 'all 0.2s'
                                                            }}
                                                            onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--cta)'}
                                                            onMouseLeave={e => e.currentTarget.style.borderColor = '#D1D5DB'}
                                                        >
                                                            {isUploading ? (
                                                                <>
                                                                    <div className="spinner-border spinner-border-sm text-primary" role="status" />
                                                                    <span style={{ fontSize: '0.75rem', color: 'var(--cta)', fontWeight: '600' }}>Compressing...</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <i className="bi bi-image" style={{ fontSize: '1.6rem', color: 'var(--cta)' }} />
                                                                    <span style={{ fontSize: '0.8rem', fontWeight: '700', color: '#374151' }}>
                                                                        Upload from Gallery
                                                                    </span>
                                                                    <span style={{ fontSize: '0.68rem', color: '#9CA3AF' }}>
                                                                        Click to pick photo
                                                                    </span>
                                                                </>
                                                            )}


                                                        </div>

                                                        {/* Or paste URL toggle */}
                                                        <div style={{ textAlign: 'center' }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleUrlInput(slot.key)}
                                                                style={{ background: 'none', border: 'none', padding: 0, fontSize: '0.72rem', color: 'var(--cta-dark)', cursor: 'pointer', textDecoration: 'underline' }}
                                                            >
                                                                {showUrlInputs[slot.key] ? 'Close URL box' : 'Or paste URL'}
                                                            </button>
                                                            {showUrlInputs[slot.key] && (
                                                                <input
                                                                    type="url"
                                                                    className="form-control"
                                                                    placeholder="https://..."
                                                                    style={{ fontSize: '0.75rem', marginTop: '6px', padding: '4px 8px' }}
                                                                    value={productForm[slot.key] || ''}
                                                                    onChange={e => setProductForm({ ...productForm, [slot.key]: e.target.value })}
                                                                />
                                                            )}


                                                        </div>
                                                    </div>
                                                )}


                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="form-group mb-3">
                                <label>Description (HTML allowed)</label>
                                <textarea className="form-control" rows="5" placeholder="Detailed product description..." value={productForm.description || ''} onChange={e => setProductForm({ ...productForm, description: e.target.value })} />
                            </div>

                            <h5 style={{ marginBottom: 15, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                Dynamic Content
                                <div className="form-check form-switch" style={{ fontSize: '1rem', fontWeight: 'normal' }}>
                                    <input
                                        className="form-check-input"
                                        type="checkbox"
                                        id="hasOfferToggle"
                                        checked={productForm.hasOffer !== false}
                                        onChange={e => setProductForm({ ...productForm, hasOffer: e.target.checked })}
                                    />
                                    <label className="form-check-label" htmlFor="hasOfferToggle">Enable Offer (Timer & Bundles)</label>
                                </div>
                            </h5>


                            <div className="form-row mb-3" style={{ display: 'flex', gap: 15 }}>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Key Features (1 per line)</label>
                                    <textarea className="form-control" rows="4" placeholder="Eco-friendly & Energy Efficient..." value={productForm.highlights || ''} onChange={e => setProductForm({ ...productForm, highlights: e.target.value })} />
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label>Why Choose Us (1 per line)</label>
                                    <textarea className="form-control" rows="4" placeholder="100% Satisfaction Guarantee..." value={productForm.whyChooseUs || ''} onChange={e => setProductForm({ ...productForm, whyChooseUs: e.target.value })} />
                                </div>
                            </div>

                            <div className="form-group mb-3">
                                <label>Specifications (Key: Value per line)</label>
                                <textarea className="form-control" rows="4" placeholder="Water Tank Capacity: 1000ml&#10;Weight: 800g" style={{ fontFamily: 'monospace' }} value={productForm.specifications || ''} onChange={e => setProductForm({ ...productForm, specifications: e.target.value })} />
                            </div>

                            <div className="form-row mb-3" style={{ display: 'flex', gap: 15, backgroundColor: '#f8fafc', padding: '15px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                                    <label style={{ color: 'var(--cta)' }}><strong>Buy 2 Discount (%)</strong></label>
                                    <input type="number" className="form-control" placeholder="e.g. 10" value={productForm.buy2Discount || ''} onChange={e => setProductForm({ ...productForm, buy2Discount: Number(e.target.value) })} />
                                </div>
                                <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                                    <label style={{ color: 'var(--cta)' }}><strong>Buy 3 Discount (%)</strong></label>
                                    <input type="number" className="form-control" placeholder="e.g. 15" value={productForm.buy3Discount || ''} onChange={e => setProductForm({ ...productForm, buy3Discount: Number(e.target.value) })} />
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F8FAFC', padding: '16px 20px', borderRadius: '10px', border: '1px solid #E2E8F0', marginBottom: 20 }}>
                                <div>
                                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#1E293B', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <i className="bi bi-box-seam" style={{ color: 'var(--cta)', fontSize: '1.1rem' }} /> Availability Status
                                    </span>
                                    <span style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '2px', display: 'block' }}>
                                        Toggle whether this item is currently available for purchase
                                    </span>
                                </div>
                                <div className="form-check form-switch" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <input
                                        type="checkbox"
                                        id="stockCheck"
                                        className="form-check-input"
                                        role="switch"
                                        checked={Boolean(productForm.in_stock)}
                                        onChange={e => {
                                            const checked = e.target.checked;
                                            setProductForm({
                                                ...productForm,
                                                in_stock: checked,
                                                stock_quantity: checked ? 9999 : 0
                                            });
                                        }}
                                        style={{ width: '40px', height: '22px', cursor: 'pointer' }}
                                    />
                                    <label htmlFor="stockCheck" className="form-check-label" style={{ fontWeight: 800, fontSize: '0.95rem', cursor: 'pointer', color: productForm.in_stock ? '#059669' : '#DC2626' }}>
                                        {productForm.in_stock ? 'In Stock' : 'Out of Stock'}
                                    </label>
                                </div>
                            </div>
                            <button type="submit" className="btn btn-primary btn-full">Save Product</button>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* ── ORDER MANAGE MODAL ── */}
            {showOrderModal && selectedOrder && createPortal(
                <div
                    className="admin-modal-overlay"
                    onClick={(e) => { if (e.target === e.currentTarget) setShowOrderModal(false) }}
                >
                    <div className="admin-modal" style={{ maxWidth: 800 }} onClick={(e) => e.stopPropagation()}>
                        <div className="admin-modal__head">
                            <h3>Manage Order: {selectedOrder.order_number}</h3>
                            <button className="close-btn" onClick={() => setShowOrderModal(false)}><i className="bi bi-x-lg" /></button>
                        </div>
                        <div className="admin-modal__body order-manage-body">
                            {/* Left: General info */}
                            <div className="order-manage-left">
                                <div style={{ marginBottom: 20, backgroundColor: '#f8fafc', padding: 15, borderRadius: 8, fontSize: '0.9rem' }}>
                                    <h5 style={{ marginTop: 0, marginBottom: 15, borderBottom: '1px solid #ddd', paddingBottom: 5 }}>Order Overview</h5>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 15, flexWrap: 'wrap', gap: '10px' }}>
                                        <div>
                                            {(() => {
                                                const ship = typeof selectedOrder.shipping_address === 'string' ? JSON.parse(selectedOrder.shipping_address) : (selectedOrder.shipping_address || {});
                                                const custName = selectedOrder.customer_shop_name || ship.shopName || ship.name || `${ship.firstName || ''} ${ship.lastName || ''}`.trim();
                                                const custPhone = selectedOrder.customer_phone || ship.phone || '';
                                                return (
                                                    <>
                                                        <p style={{ margin: '0 0 5px 0' }}><strong>Customer:</strong> {custName} {custPhone ? `(+91 ${custPhone})` : ''}</p>
                                                        <p style={{ margin: '0 0 5px 0' }}><strong>Payment:</strong> {selectedOrder.payment_method?.toUpperCase()}
                                                            <span style={{
                                                                marginLeft: 6,
                                                                background: selectedOrder.status === 'pending_verification' ? '#FEF3C7' : '#DCFCE7',
                                                                color: selectedOrder.status === 'pending_verification' ? '#92400E' : '#15803D',
                                                                padding: '2px 8px',
                                                                borderRadius: '4px',
                                                                fontSize: '0.75rem',
                                                                fontWeight: 700
                                                            }}>
                                                                {selectedOrder.status === 'pending_verification' ? 'Pending Verification' : 'Verified / Confirmed'}
                                                            </span>
                                                        </p>
                                                        <p style={{ margin: '0 0 5px 0' }}><strong>UTR / Ref Number:</strong> <code>{selectedOrder.utr_number || selectedOrder.payment_id || 'N/A'}</code></p>
                                                        {selectedOrder.tracking_number && (
                                                            <p style={{ margin: '0 0 5px 0' }}>
                                                                <strong>Courier:</strong> <span style={{ color: '#92400E', fontWeight: 700 }}>{selectedOrder.courier_name || 'Courier'}</span> ({selectedOrder.tracking_number})
                                                            </p>
                                                        )}
                                                        <p style={{ margin: 0 }}><strong>Date:</strong> {new Date(selectedOrder.created_at).toLocaleString()}</p>
                                                    </>
                                                );
                                            })()}
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <p style={{ margin: '0 0 5px 0' }}>Subtotal: ₹{selectedOrder.subtotal}</p>
                                            {selectedOrder.discount > 0 && <p style={{ margin: '0 0 5px 0', color: 'green' }}>Discount: -₹{selectedOrder.discount}</p>}
                                            <p style={{ margin: '0 0 5px 0' }}>Delivery: {selectedOrder.delivery_fee ? `₹${selectedOrder.delivery_fee}` : 'Free'}</p>
                                            <p style={{ margin: 0, fontWeight: 'bold', fontSize: '1.2rem', color: '#B45309' }}>Total: ₹{selectedOrder.total}</p>
                                        </div>
                                    </div>

                                    {/* Action Shortcuts */}
                                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid #E2E8F0', marginTop: '10px' }}>
                                        {selectedOrder.status === 'pending_verification' && (
                                            <button
                                                type="button"
                                                className="btn btn-sm"
                                                style={{ background: '#059669', color: '#FFFFFF', fontWeight: 700 }}
                                                onClick={() => handleApprovePayment(selectedOrder.id)}
                                            >
                                                <i className="bi bi-check-lg" /> Approve Payment
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-warning"
                                            style={{ fontWeight: 700 }}
                                            onClick={() => openDispatchModal(selectedOrder)}
                                        >
                                            <i className="bi bi-truck" /> {selectedOrder.tracking_number ? 'Update Courier Tracking' : 'Dispatch via Courier'}
                                        </button>

                                        <button
                                            type="button"
                                            className="btn btn-sm"
                                            style={{ background: '#25D366', color: '#FFFFFF', fontWeight: 700 }}
                                            onClick={() => handleWhatsAppOrder(selectedOrder)}
                                        >
                                            <i className="bi bi-whatsapp" /> WhatsApp Customer
                                        </button>

                                        <button
                                            type="button"
                                            className="btn btn-sm btn-warning"
                                            style={{ fontWeight: 700, color: '#1E293B', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                            onClick={() => openEditPortal(selectedOrder)}
                                            title="Open Billing & Shipping Portal to edit customer address, courier, and prices (Tally style)"
                                        >
                                            <i className="bi bi-pencil-square" /> Edit Bill & Label Portal
                                        </button>

                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-dark"
                                            style={{ fontWeight: 700 }}
                                            onClick={() => openPrintLabelModal(selectedOrder)}
                                        >
                                            <i className="bi bi-printer-fill" /> Print Shipping Label
                                        </button>

                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-success"
                                            style={{ fontWeight: 700 }}
                                            onClick={() => openBillModal(selectedOrder)}
                                        >
                                            <i className="bi bi-file-earmark-text" /> Delivery Challan
                                        </button>

                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-primary"
                                            style={{ fontWeight: 700 }}
                                            onClick={() => openTaxInvoiceModal(selectedOrder)}
                                        >
                                            <i className="bi bi-file-earmark-spreadsheet" /> Tax Invoice (Tally)
                                        </button>

                                        <a
                                            href={`/track/${selectedOrder.order_number}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn btn-sm btn-outline-secondary"
                                        >
                                            <i className="bi bi-box-arrow-up-right" /> Tracking Page
                                        </a>

                                        {selectedOrder.status !== 'cancelled' ? (
                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-danger"
                                                style={{ fontWeight: 700 }}
                                                onClick={() => handleCancelOrder(selectedOrder)}
                                                title="Reject / Cancel this order"
                                            >
                                                <i className="bi bi-x-circle" /> Reject Order
                                            </button>
                                        ) : (
                                            <span style={{ fontSize: '0.8rem', color: '#DC2626', fontWeight: 800, padding: '4px 8px', background: '#FEE2E2', borderRadius: '4px' }}>
                                                Order Cancelled
                                            </span>
                                        )}

                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-danger"
                                            style={{ fontWeight: 700 }}
                                            onClick={() => handleDeleteOrder(selectedOrder)}
                                            title="Permanently Delete this order"
                                        >
                                            <i className="bi bi-trash" /> Delete Order
                                        </button>
                                    </div>

                                    {/* Handle relation vs jsonb shipping details based on what exists */}
                                    {(selectedOrder.addresses || selectedOrder.shipping_details) && (() => {
                                        const addr = selectedOrder.addresses || selectedOrder.shipping_details;
                                        return (
                                            <div style={{ backgroundColor: '#fff', padding: 10, borderRadius: 6, border: '1px solid #eee' }}>
                                                <strong><i className="bi bi-geo-alt" /> Shipping To:</strong><br />
                                                {addr.full_name || addr.name}, {addr.phone}<br />
                                                {addr.line1 || addr.address}, {addr.city}, {addr.state} {addr.pincode}
                                            </div>
                                        )
                                    })()}
                                </div>

                                <h5><i className="bi bi-bag" /> Order Items</h5>
                                <div style={{ maxHeight: 180, overflowY: 'auto', marginBottom: 25, border: '1px solid #eee', borderRadius: 8, padding: 10 }}>
                                    {(selectedOrder.order_items || []).map(item => (
                                        <div key={item.id} style={{ display: 'flex', gap: 15, padding: '10px 0', borderBottom: '1px solid #f1f5f9' }}>
                                            <img
                                                src={formatImageUrl(item.image_url)}
                                                alt={item.name}
                                                width={50}
                                                height={50}
                                                loading="lazy"
                                                decoding="async"
                                                referrerPolicy="no-referrer"
                                                onError={handleAdminImgError}
                                                style={{ objectFit: 'contain', borderRadius: 4, border: '1px solid #eee', backgroundColor: '#F9FAFB' }}
                                            />
                                            <div>
                                                <p style={{ margin: 0, fontWeight: 600 }}>
                                                    {item.name}
                                                    {item.color ? <span style={{ color: '#666', fontWeight: 400, marginLeft: 6 }}>({item.color})</span> : null}
                                                </p>
                                                <p style={{ margin: 0, fontSize: '0.85rem', color: '#666', marginTop: 4 }}>Qty: {item.quantity} × ₹{item.price}</p>
                                            </div>
                                        </div>
                                    ))}
                                    {(!selectedOrder.order_items || selectedOrder.order_items.length === 0) && <p style={{ color: '#999', margin: 0 }}>No items found.</p>}
                                </div>

                                <h5><i className="bi bi-arrow-repeat" /> Order Status</h5>
                                <select className="form-control" value={selectedOrder.status} onChange={handleUpdateOrderStatus} style={{ marginBottom: 20 }}>
                                    <option value="confirmed">Confirmed</option>
                                    <option value="processing">Processing</option>
                                    <option value="shipped">Shipped</option>
                                    <option value="out_for_delivery">Out for Delivery</option>
                                    <option value="delivered">Delivered</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>

                                <h5 style={{ marginTop: 20 }}>Tracking History</h5>
                                <div className="admin-tracking-list">
                                    {(selectedOrder.order_tracking || []).map(t => (
                                        <div key={t.id} style={{ padding: '10px 0', borderBottom: '1px solid #eee' }}>
                                            <strong><i className="bi bi-clock" /> {new Date(t.timestamp).toLocaleString()}</strong>
                                            <p style={{ margin: '4px 0 0 0' }}>{t.label} <code>({t.status})</code> {t.is_current && <span className="badge badge-success">Active</span>}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Right: Add new milestone */}
                            <div className="order-manage-right">
                                <h5><i className="bi bi-plus-circle" /> Broadcast New Update</h5>
                                <p style={{ fontSize: '0.85rem', color: '#666', marginBottom: 20 }}>
                                    This broadcasts LIVE via WebSockets to the user's tracking page!
                                </p>
                                <form onSubmit={handleTrackingSubmit}>
                                    <div className="form-group mb-2">
                                        <label>Event Label (e.g. Scanned at Hub)</label>
                                        <input type="text" className="form-control" required value={trackingForm.label} onChange={e => setTrackingForm({ ...trackingForm, label: e.target.value })} />
                                    </div>
                                    <div className="form-group mb-2">
                                        <label>Description</label>
                                        <textarea className="form-control" rows="2" value={trackingForm.description} onChange={e => setTrackingForm({ ...trackingForm, description: e.target.value })} />
                                    </div>
                                    <div className="form-group mb-3">
                                        <label>Related System Status</label>
                                        <select className="form-control" value={trackingForm.status} onChange={e => setTrackingForm({ ...trackingForm, status: e.target.value })}>
                                            <option value="processing">Processing</option>
                                            <option value="shipped">Shipped</option>
                                            <option value="delivered">Delivered</option>
                                        </select>
                                    </div>
                                    <div className="form-check mb-3">
                                        <input type="checkbox" id="currentMilestone" className="form-check-input" checked={trackingForm.is_current} onChange={e => setTrackingForm({ ...trackingForm, is_current: e.target.checked })} />
                                        <label htmlFor="currentMilestone" className="form-check-label">Mark as Current Status</label>
                                    </div>
                                    <button type="submit" className="btn btn-primary btn-full">
                                        <i className="bi bi-broadcast" /> Push Update
                                    </button>
                                </form>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* ── QUICK COURIER DISPATCH MODAL ── */}
            {dispatchModalOrder && createPortal(
                <div
                    className="admin-modal-overlay"
                    onClick={(e) => { if (e.target === e.currentTarget) setDispatchModalOrder(null) }}
                >
                    <div className="admin-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
                        <div className="admin-modal__head">
                            <h3>
                                <i className="bi bi-truck" style={{ color: '#D97706', marginRight: '8px' }} />
                                Dispatch: {dispatchModalOrder.order_number}
                            </h3>
                            <button className="close-btn" onClick={() => setDispatchModalOrder(null)}>
                                <i className="bi bi-x-lg" />
                            </button>
                        </div>
                        <form className="admin-modal__body" onSubmit={handleSaveDispatch}>
                            {(() => {
                                const ship = typeof dispatchModalOrder.shipping_address === 'string' ? JSON.parse(dispatchModalOrder.shipping_address) : (dispatchModalOrder.shipping_address || {});
                                const name = dispatchModalOrder.customer_shop_name || ship.shopName || ship.name || `${ship.firstName || ''} ${ship.lastName || ''}`.trim();
                                const phone = dispatchModalOrder.customer_phone || ship.phone || '';
                                const addr = `${dispatchModalOrder.customer_address || ship.address || ''}, ${dispatchModalOrder.customer_city || ship.city || ''} (${dispatchModalOrder.customer_pincode || ship.pincode || ''})`.trim();
                                return (
                                    <div style={{ background: '#FFFBEB', padding: '14px', borderRadius: '8px', border: '1px solid #FCD34D', marginBottom: '16px' }}>
                                        <div style={{ fontWeight: 700, color: '#92400E' }}>
                                            Customer: {name} {phone ? `(+91 ${phone})` : ''}
                                        </div>
                                        <div style={{ fontSize: '0.85rem', color: '#78350F', marginTop: '4px' }}>
                                            Deliver to: {addr}
                                        </div>
                                    </div>
                                );
                            })()}

                            <div className="form-group mb-3">
                                <label style={{ fontWeight: 700 }}>Select Courier Partner *</label>
                                <select
                                    className="form-control"
                                    value={dispatchForm.courier_name}
                                    onChange={(e) => setDispatchForm({ ...dispatchForm, courier_name: e.target.value })}
                                    required
                                >
                                    <option value="DTDC">DTDC Courier</option>
                                    <option value="Shree Maruti">Shree Maruti Courier</option>
                                    <option value="Delhivery">Delhivery</option>
                                    <option value="Other">Other Courier</option>
                                </select>
                            </div>

                            <div className="form-group mb-3">
                                <label style={{ fontWeight: 700 }}>Consignment / Tracking Number *</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="e.g. D12345678 or SMC98765432"
                                    value={dispatchForm.tracking_number}
                                    onChange={(e) => setDispatchForm({ ...dispatchForm, tracking_number: e.target.value })}
                                    required
                                    autoFocus
                                    style={{ fontSize: '1.05rem', fontWeight: 700, letterSpacing: '0.5px' }}
                                />
                                <small className="form-text text-muted" style={{ display: 'block', marginTop: '4px' }}>
                                    This tracking number will automatically generate live tracking deep-links on your website.
                                </small>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => setDispatchModalOrder(null)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    style={{ background: '#D97706', borderColor: '#D97706', fontWeight: 700 }}
                                >
                                    <i className="bi bi-check2-circle" /> Save & Mark Dispatched
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* ── COURIER SHIPPING LABEL (TO & FROM) PRINT MODAL ── */}
            {printLabelOrder && createPortal(
                <div
                    className="admin-modal-overlay"
                    style={{ overflowY: 'auto', padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={(e) => { if (e.target === e.currentTarget) setPrintLabelOrder(null) }}
                >
                    <div
                        className="admin-modal"
                        style={{
                            maxWidth: '560px',
                            width: '100%',
                            maxHeight: '90vh',
                            display: 'flex',
                            flexDirection: 'column',
                            borderRadius: '16px',
                            overflow: 'hidden',
                            boxShadow: '0 25px 60px rgba(0,0,0,0.3)',
                            margin: 'auto'
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Pinned Modal Header */}
                        <div className="admin-modal__head no-print" style={{ flexShrink: 0, padding: '12px 20px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <i className="bi bi-printer-fill" style={{ color: '#D97706' }} />
                                    Courier Shipping Label (TO & FROM)
                                </h3>
                                <div style={{ fontSize: '0.78rem', color: '#6B7280', marginTop: '2px' }}>
                                    Parcel Shipping Label for Order #{printLabelOrder.order_number}
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-warning"
                                    onClick={() => {
                                        const ord = printLabelOrder;
                                        setPrintLabelOrder(null);
                                        openEditPortal(ord);
                                    }}
                                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    title="Open Tally-style portal to edit customer address, courier, and prices"
                                >
                                    <i className="bi bi-pencil-square" /> Edit in Billing Portal
                                </button>
                                <button className="close-btn" onClick={() => setPrintLabelOrder(null)}>
                                    <i className="bi bi-x-lg" />
                                </button>
                            </div>
                        </div>

                        {/* Scrollable Modal Body */}
                        <div className="admin-modal__body preview-modal-body" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '16px 20px', background: '#F8FAFC' }}>
                            <div className="preview-document-scroll">
                                {/* Printable Label Box */}
                                <div className="shipping-label-printable" id="printable-shipping-label" style={{
                                background: '#FFFFFF',
                                border: '2px solid #111827',
                                borderRadius: '8px',
                                padding: '16px',
                                color: '#111827',
                                fontFamily: 'Arial, sans-serif',
                                boxShadow: '0 4px 12px rgba(0,0,0,0.06)'
                            }}>
                                {/* Header */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #111827', paddingBottom: '10px', marginBottom: '12px' }}>
                                    <div>
                                        <div style={{ fontSize: '1.35rem', fontWeight: 900, letterSpacing: '0.5px' }}>
                                            S.N.T
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <div style={{ background: '#111827', color: '#FFFFFF', padding: '3px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase' }}>
                                            {printLabelOrder.courier_name ? printLabelOrder.courier_name.toUpperCase() : 'PREPAID PARCEL'}
                                        </div>
                                        <div style={{ fontSize: '0.8125rem', fontWeight: 700, fontFamily: 'monospace', marginTop: '4px' }}>
                                            #{printLabelOrder.order_number}
                                        </div>
                                    </div>
                                </div>

                                {/* Consignment Barcode / Tracking Number */}
                                {printLabelOrder.tracking_number && (
                                    <div style={{ background: '#F3F4F6', padding: '6px 10px', borderRadius: '6px', marginBottom: '12px', border: '1px dashed #9CA3AF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase' }}>
                                            {printLabelOrder.courier_name || 'Courier'} AWB / Consignment No:
                                        </span>
                                        <code style={{ fontSize: '1.1rem', fontWeight: 900, color: '#111827' }}>
                                            {printLabelOrder.tracking_number}
                                        </code>
                                    </div>
                                )}

                                {/* TO SECTION (Large, High Contrast) */}
                                <div style={{ border: '2px solid #111827', borderRadius: '6px', padding: '12px', marginBottom: '12px' }}>
                                    <div style={{ fontSize: '0.75rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.5px', color: '#4B5563', borderBottom: '1px solid #E5E7EB', paddingBottom: '4px', marginBottom: '8px' }}>
                                        DELIVER TO (Consignee):
                                    </div>
                                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#000000' }}>
                                        {printLabelOrder.recipient_name || printLabelOrder.customer_shop_name || 'Customer'}
                                    </div>
                                    {printLabelOrder.contact_person && (
                                        <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#374151', marginTop: '2px' }}>
                                            Person name: {printLabelOrder.contact_person}
                                        </div>
                                    )}
                                    <div style={{ fontSize: '1rem', lineHeight: '1.4', marginTop: '6px', fontWeight: 600, color: '#111827' }}>
                                        {printLabelOrder.address || printLabelOrder.customer_address || ''}
                                    </div>
                                    <div style={{ fontSize: '1.15rem', fontWeight: 900, marginTop: '4px', color: '#000000' }}>
                                        {printLabelOrder.city || printLabelOrder.customer_city ? `${printLabelOrder.city || printLabelOrder.customer_city}, ` : ''}
                                        {printLabelOrder.state || printLabelOrder.customer_state ? `${printLabelOrder.state || printLabelOrder.customer_state} ` : ''}
                                        - {printLabelOrder.pincode || printLabelOrder.customer_pincode || ''}
                                    </div>
                                    <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px dashed #D1D5DB', fontSize: '1.15rem', fontWeight: 900, color: '#000000' }}>
                                        📞 PHONE: +91 {printLabelOrder.phone || printLabelOrder.customer_phone || ''}
                                    </div>
                                </div>

                                {/* FROM SECTION */}
                                <div style={{ border: '1px solid #6B7280', borderRadius: '6px', padding: '8px 10px', marginBottom: '8px', background: '#FAFAFA' }}>
                                    <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: '#4B5563', marginBottom: '4px' }}>
                                        From (Sender):
                                    </div>
                                    <div style={{ fontSize: '1rem', fontWeight: 800, color: '#111827' }}>
                                        S.N.T
                                    </div>
                                    <div style={{ fontSize: '0.9rem', lineHeight: '1.4', marginTop: '4px', fontWeight: 600, color: '#111827' }}>
                                        Amanpuri B-54, Nangloi, New Delhi - 110041
                                    </div>
                                    <div style={{ fontSize: '0.875rem', fontWeight: 800, marginTop: '4px', color: '#111827' }}>
                                        📞 PHONE: +91 81787 68308
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                        {/* Pinned Action Footer */}
                        <div className="no-print" style={{ flexShrink: 0, padding: '12px 20px', background: '#FFFFFF', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                {printLabelOrder.status !== 'cancelled' ? (
                                    <button
                                        type="button"
                                        className="btn btn-outline-danger btn-sm"
                                        style={{ fontWeight: 700 }}
                                        onClick={() => handleCancelOrder(printLabelOrder)}
                                        title="Cancel / Reject this order"
                                    >
                                        <i className="bi bi-x-circle" /> Reject Order
                                    </button>
                                ) : (
                                    <span style={{ fontSize: '0.8rem', color: '#DC2626', fontWeight: 800, padding: '4px 8px', background: '#FEE2E2', borderRadius: '4px' }}>
                                        Cancelled
                                    </span>
                                )}
                                <button
                                    type="button"
                                    className="btn btn-outline-danger btn-sm"
                                    style={{ fontWeight: 700 }}
                                    onClick={() => handleDeleteOrder(printLabelOrder)}
                                    title="Permanently Delete this order"
                                >
                                    <i className="bi bi-trash" /> Delete Order
                                </button>
                            </div>

                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => setPrintLabelOrder(null)}
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    style={{ background: '#111827', borderColor: '#111827', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                                    onClick={handlePrintShippingLabel}
                                >
                                    <i className="bi bi-printer-fill" /> Print / Save as PDF
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* ── CLEAN DELIVERY CHALLAN PRINT MODAL ── */}
            {billOrder && createPortal(
                <div
                    className="admin-modal-overlay"
                    style={{ overflowY: 'auto', padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={(e) => { if (e.target === e.currentTarget) setBillOrder(null) }}
                >
                    <div
                        className="admin-modal"
                        style={{
                            maxWidth: '840px',
                            width: '100%',
                            maxHeight: '92vh',
                            display: 'flex',
                            flexDirection: 'column',
                            borderRadius: '16px',
                            overflow: 'hidden',
                            boxShadow: '0 25px 60px rgba(0,0,0,0.35)',
                            margin: 'auto'
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Pinned Modal Header */}
                        <div className="admin-modal__head no-print" style={{ flexShrink: 0, padding: '14px 20px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <i className="bi bi-file-earmark-text" style={{ color: '#059669' }} />
                                    Delivery Challan
                                </h3>
                                <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: '2px' }}>
                                    DC-#{billOrder.order_number} &bull; Sender: S.N.T (Nangloi, New Delhi)
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-warning"
                                    onClick={() => {
                                        const ord = billOrder;
                                        setBillOrder(null);
                                        openEditPortal(ord);
                                    }}
                                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    title="Open Tally-style portal to edit customer address, courier, and prices"
                                >
                                    <i className="bi bi-pencil-square" /> Edit in Billing Portal
                                </button>
                                <button className="close-btn" onClick={() => setBillOrder(null)}>
                                    <i className="bi bi-x-lg" />
                                </button>
                            </div>
                        </div>

                        {/* Scrollable Modal Body */}
                        <div className="admin-modal__body preview-modal-body" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '20px', background: '#F8FAFC' }}>
                            <div className="preview-document-scroll">
                                {/* Printable Bill Box */}
                                <div className="bill-printable" id="printable-tax-invoice" style={{
                                background: '#FFFFFF',
                                border: '2px solid #111827',
                                borderRadius: '6px',
                                padding: '24px',
                                color: '#111827',
                                fontFamily: 'Arial, sans-serif',
                                fontSize: '13px',
                                lineHeight: '1.4',
                                boxShadow: '0 4px 12px rgba(0,0,0,0.06)'
                            }}>
                                {/* 1. Header */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #111827', paddingBottom: '14px', marginBottom: '14px' }}>
                                    <div>
                                        <div style={{ fontSize: '1.6rem', fontWeight: 900, letterSpacing: '1px', color: '#111827' }}>
                                            S.N.Traders
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#4B5563', marginTop: '3px' }}>
                                            Amanpuri B-54, Nangloi, New Delhi - 110041
                                        </div>
                                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#111827', marginTop: '3px' }}>
                                            📞 Phone / WhatsApp: +91 81787 68308
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <div style={{ display: 'inline-block', background: '#111827', color: '#FFFFFF', padding: '4px 12px', borderRadius: '4px', fontSize: '0.85rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                            DELIVERY CHALLAN
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: '4px', fontWeight: 600 }}>
                                            ORIGINAL FOR RECIPIENT
                                        </div>
                                        <div style={{ marginTop: '6px', fontSize: '0.9rem', fontWeight: 800 }}>
                                            Challan No: <span style={{ fontFamily: 'monospace' }}>DC-{billOrder.order_number}</span>
                                        </div>
                                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151' }}>
                                            Date: {new Date(billOrder.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                        </div>
                                    </div>
                                </div>

                                {/* 2. Customer & Dispatch Details */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', borderBottom: '1.5px solid #111827', paddingBottom: '12px', marginBottom: '16px' }}>
                                    <div style={{ borderRight: '1px dashed #D1D5DB', paddingRight: '12px' }}>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 900, textTransform: 'uppercase', color: '#4B5563', marginBottom: '4px' }}>
                                            BILLED TO / CONSIGNEE:
                                        </div>
                                        <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#000000' }}>
                                            {billOrder.customer_shop_name || 'Valued Customer'}
                                        </div>
                                        {billOrder.contact_person && (
                                            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginTop: '2px' }}>
                                                Attn: {billOrder.contact_person}
                                            </div>
                                        )}
                                        <div style={{ fontSize: '0.85rem', color: '#1F2937', marginTop: '4px', lineHeight: 1.35 }}>
                                            {billOrder.customer_address || ''}
                                        </div>
                                        <div style={{ fontSize: '0.85rem', fontWeight: 800, marginTop: '2px' }}>
                                            {billOrder.customer_city ? `${billOrder.customer_city}, ` : ''}{billOrder.customer_state ? `${billOrder.customer_state} ` : ''}- {billOrder.customer_pincode || ''}
                                        </div>
                                        <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#000000', marginTop: '4px' }}>
                                            📞 Contact: +91 {billOrder.customer_phone || ''}
                                        </div>
                                    </div>

                                    <div style={{ paddingLeft: '8px' }}>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 900, textTransform: 'uppercase', color: '#4B5563', marginBottom: '4px' }}>
                                            DISPATCH & PAYMENT INFO:
                                        </div>
                                        <div style={{ fontSize: '0.85rem', marginBottom: '3px' }}>
                                            <strong>Order ID:</strong> #{billOrder.order_number}
                                        </div>
                                        <div style={{ fontSize: '0.85rem', marginBottom: '3px' }}>
                                            <strong>Payment Mode:</strong> UPI
                                        </div>
                                        {billOrder.utr_number && (
                                            <div style={{ fontSize: '0.85rem', marginBottom: '3px' }}>
                                                <strong>UTR / Transaction Ref:</strong> <code style={{ fontWeight: 800 }}>{billOrder.utr_number}</code>
                                            </div>
                                        )}
                                        <div style={{ fontSize: '0.85rem', marginBottom: '3px' }}>
                                            <strong>Courier:</strong> {billOrder.courier_name || 'Standard Courier Service'}
                                        </div>
                                        {billOrder.tracking_number && (
                                            <div style={{ fontSize: '0.85rem', marginBottom: '3px' }}>
                                                <strong>AWB / Tracking No:</strong> <code style={{ fontWeight: 800 }}>{billOrder.tracking_number}</code>
                                            </div>
                                        )}
                                        <div style={{ fontSize: '0.85rem' }}>
                                            <strong>Dispatched From:</strong> Nangloi, New Delhi - 110041
                                        </div>
                                    </div>
                                </div>

                                {/* 3. Items Table */}
                                {(() => {
                                    const items = billOrder.order_items || [];
                                    const calculatedSubtotal = items.reduce((sum, item) => sum + (Number(item.price || 0) * Number(item.quantity || 1)), 0);
                                    const shippingFee = Number(billShippingCharge || 0);
                                    const grandTotal = calculatedSubtotal + shippingFee;

                                    return (
                                        <>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '14px' }}>
                                                <thead>
                                                    <tr style={{ background: '#F3F4F6' }}>
                                                        <th style={{ border: '1px solid #9CA3AF', padding: '6px 8px', fontSize: '0.75rem', fontWeight: 800, textAlign: 'center', width: '36px' }}>#</th>
                                                        <th style={{ border: '1px solid #9CA3AF', padding: '6px 8px', fontSize: '0.75rem', fontWeight: 800, textAlign: 'left' }}>Item Description</th>
                                                        <th style={{ border: '1px solid #9CA3AF', padding: '6px 8px', fontSize: '0.75rem', fontWeight: 800, textAlign: 'center', width: '60px' }}>Qty</th>
                                                        <th style={{ border: '1px solid #9CA3AF', padding: '6px 8px', fontSize: '0.75rem', fontWeight: 800, textAlign: 'right', width: '95px' }}>Rate (₹)</th>
                                                        <th style={{ border: '1px solid #9CA3AF', padding: '6px 8px', fontSize: '0.75rem', fontWeight: 800, textAlign: 'right', width: '105px' }}>Amount (₹)</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {items.length === 0 ? (
                                                        <tr>
                                                            <td colSpan="5" style={{ textAlign: 'center', padding: '12px', border: '1px solid #D1D5DB' }}>
                                                                Order Items (Total: ₹{billOrder.total})
                                                            </td>
                                                        </tr>
                                                    ) : (
                                                        items.map((item, idx) => {
                                                            const qty = Number(item.quantity || 1);
                                                            const price = Number(item.price || 0);
                                                            const lineTotal = qty * price;
                                                            const itemTitle = item.name || item.title || item.product_name || 'Automotive Key Blank';
                                                            return (
                                                                <tr key={item.id || idx}>
                                                                    <td style={{ border: '1px solid #D1D5DB', padding: '6px 8px', textAlign: 'center', fontSize: '0.8rem' }}>{idx + 1}</td>
                                                                    <td style={{ border: '1px solid #D1D5DB', padding: '6px 10px', fontSize: '0.85rem' }}>
                                                                        <div style={{ fontWeight: 700, color: '#111827' }}>
                                                                            {itemTitle}
                                                                        </div>
                                                                        {item.sku && <span style={{ fontSize: '0.72rem', color: '#6B7280', display: 'block', marginTop: '2px' }}>SKU: {item.sku}</span>}
                                                                    </td>
                                                                    <td style={{ border: '1px solid #D1D5DB', padding: '6px 8px', textAlign: 'center', fontSize: '0.82rem', fontWeight: 700 }}>{qty}</td>
                                                                    <td style={{ border: '1px solid #D1D5DB', padding: '6px 8px', textAlign: 'right', fontSize: '0.82rem' }}>{price.toFixed(2)}</td>
                                                                    <td style={{ border: '1px solid #D1D5DB', padding: '6px 8px', textAlign: 'right', fontSize: '0.85rem', fontWeight: 700 }}>{lineTotal.toFixed(2)}</td>
                                                                </tr>
                                                            );
                                                        })
                                                    )}
                                                </tbody>
                                            </table>

                                            {/* 4. Total and In Words */}
                                            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '16px', marginBottom: '14px' }}>
                                                <div style={{ border: '1px solid #E5E7EB', borderRadius: '6px', padding: '10px 12px', background: '#FAFAFA' }}>
                                                    <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', color: '#6B7280', marginBottom: '4px' }}>
                                                        Amount In Words:
                                                    </div>
                                                    <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#111827', fontStyle: 'italic', lineHeight: 1.3 }}>
                                                        {numberToIndianWords(grandTotal)}
                                                    </div>
                                                    <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed #D1D5DB', fontSize: '0.75rem', color: '#4B5563' }}>
                                                        <strong>Bank / UPI Details for Payment:</strong><br />
                                                        Payee: <strong>S.N.T</strong> &bull; UPI / PhonePe / GPay: <strong>+91 81787 68308</strong>
                                                    </div>
                                                </div>

                                                <div style={{ border: '1px solid #111827', borderRadius: '6px', overflow: 'hidden' }}>
                                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                                                        <tbody>
                                                            <tr>
                                                                <td style={{ padding: '6px 10px', borderBottom: '1px solid #E5E7EB', color: '#4B5563' }}>Subtotal (Goods):</td>
                                                                <td style={{ padding: '6px 10px', borderBottom: '1px solid #E5E7EB', textAlign: 'right', fontWeight: 600 }}>₹{calculatedSubtotal.toFixed(2)}</td>
                                                            </tr>
                                                            <tr>
                                                                <td style={{ padding: '6px 10px', borderBottom: '1px solid #E5E7EB', color: '#1E40AF', fontWeight: 700 }}>
                                                                    Shipping & Handling Charges:
                                                                </td>
                                                                <td style={{ padding: '6px 10px', borderBottom: '1px solid #E5E7EB', textAlign: 'right', fontWeight: 700, color: '#1E40AF' }}>
                                                                    {shippingFee > 0 ? `₹${shippingFee.toFixed(2)}` : 'FREE'}
                                                                </td>
                                                            </tr>
                                                            <tr style={{ background: '#F3F4F6', borderTop: '2px solid #111827' }}>
                                                                <td style={{ padding: '8px 10px', fontWeight: 900, fontSize: '0.95rem' }}>GRAND TOTAL:</td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 900, fontSize: '1.1rem', color: '#000000' }}>
                                                                    ₹{grandTotal.toFixed(2)}
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>

                                            {/* 5. Terms & Signatures */}
                                            <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '16px', borderTop: '1px solid #111827', paddingTop: '10px', marginTop: '10px' }}>
                                                <div style={{ fontSize: '0.75rem', color: '#1F2937', lineHeight: 1.5 }}>
                                                    <div style={{ fontWeight: 800, textTransform: 'uppercase', color: '#111827', marginBottom: '4px' }}>
                                                        Terms & Conditions:
                                                    </div>
                                                    <div style={{ fontWeight: 600 }}>Goods Delivered only Approval basic</div>
                                                    <div style={{ marginTop: '2px' }}>.Goods sent on approval basis only. Please approve or return within 7 days, else it will be treated as a confirmed</div>
                                                </div>
                                                <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'flex-end', minHeight: '65px' }}>
                                                    <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#111827' }}>
                                                        For S.N.T
                                                    </div>
                                                    <div style={{ fontSize: '0.72rem', color: '#6B7280', borderTop: '1px solid #9CA3AF', width: '140px', textAlign: 'center', paddingTop: '4px', fontWeight: 700 }}>
                                                        Authorized Signatory
                                                    </div>
                                                </div>
                                            </div>
                                        </>
                                    );
                                })()}
                            </div>
                        </div>
                    </div>

                        {/* Pinned Action Footer */}
                        <div className="no-print" style={{ flexShrink: 0, padding: '12px 20px', background: '#FFFFFF', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                {billOrder.status !== 'cancelled' ? (
                                    <button
                                        type="button"
                                        className="btn btn-outline-danger btn-sm"
                                        style={{ fontWeight: 700 }}
                                        onClick={() => handleCancelOrder(billOrder)}
                                        title="Cancel / Reject this order"
                                    >
                                        <i className="bi bi-x-circle" /> Reject Order
                                    </button>
                                ) : (
                                    <span style={{ fontSize: '0.8rem', color: '#DC2626', fontWeight: 800, padding: '4px 8px', background: '#FEE2E2', borderRadius: '4px' }}>
                                        Cancelled
                                    </span>
                                )}
                                <button
                                    type="button"
                                    className="btn btn-outline-danger btn-sm"
                                    style={{ fontWeight: 700 }}
                                    onClick={() => handleDeleteOrder(billOrder)}
                                    title="Permanently Delete this order"
                                >
                                    <i className="bi bi-trash" /> Delete Order
                                </button>
                            </div>

                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => setBillOrder(null)}
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    style={{ background: '#059669', borderColor: '#059669', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                                    onClick={handlePrintBill}
                                >
                                    <i className="bi bi-printer-fill" /> Print Challan / Save PDF
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* ── DEDICATED ORDER BILLING & SHIPPING PORTAL MODAL ── */}
            {editPortalOrder && createPortal(
                <div
                    className="admin-modal-overlay"
                    style={{ overflowY: 'auto', padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={(e) => { if (e.target === e.currentTarget) setEditPortalOrder(null) }}
                >
                    <div
                        className="admin-modal"
                        style={{
                            maxWidth: '920px',
                            width: '100%',
                            maxHeight: '92vh',
                            display: 'flex',
                            flexDirection: 'column',
                            borderRadius: '16px',
                            overflow: 'hidden',
                            boxShadow: '0 25px 60px rgba(0,0,0,0.35)',
                            margin: 'auto'
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="admin-modal__head" style={{ flexShrink: 0, padding: '14px 20px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <i className="bi bi-pencil-square" style={{ color: '#D97706' }} />
                                    Order Billing & Shipping Portal: #{editPortalOrder.order_number}
                                </h3>
                                <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: '2px' }}>
                                    Edit customer details, address, and product prices here (like in Tally). Both Delivery Challan and Shipping Label will reflect these exact changes.
                                </div>
                            </div>
                            <button className="close-btn" onClick={() => setEditPortalOrder(null)}>
                                <i className="bi bi-x-lg" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="admin-modal__body" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '20px', background: '#F8FAFC' }}>
                            {/* 1. Customer & Consignee Details */}
                            <div style={{ background: '#FFFFFF', borderRadius: '10px', border: '1px solid #E2E8F0', padding: '16px', marginBottom: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#1E40AF', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <i className="bi bi-geo-alt-fill" /> 1. Customer & Delivery Address
                                </div>
                                <div className="portal-form-grid portal-form-grid-3">
                                    <div>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px', display: 'block' }}>Shop / Customer Name *</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            style={{ fontWeight: 700 }}
                                            value={editPortalOrder.customer_shop_name || ''}
                                            onChange={(e) => setEditPortalOrder({ ...editPortalOrder, customer_shop_name: e.target.value })}
                                            placeholder="e.g. Raja Key Maker"
                                        />
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px', display: 'block' }}>Contact Person Name</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            value={editPortalOrder.contact_person || ''}
                                            onChange={(e) => setEditPortalOrder({ ...editPortalOrder, contact_person: e.target.value })}
                                            placeholder="Attn / Person Name"
                                        />
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px', display: 'block' }}>Mobile / Phone Number *</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            style={{ fontWeight: 700 }}
                                            value={editPortalOrder.customer_phone || ''}
                                            onChange={(e) => setEditPortalOrder({ ...editPortalOrder, customer_phone: e.target.value })}
                                            placeholder="10 Digit Phone Number"
                                        />
                                    </div>
                                </div>
                                <div style={{ marginBottom: '12px' }}>
                                    <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px', display: 'block' }}>Complete Street Address *</label>
                                    <textarea
                                        rows={2}
                                        className="form-control form-control-sm"
                                        value={editPortalOrder.customer_address || ''}
                                        onChange={(e) => setEditPortalOrder({ ...editPortalOrder, customer_address: e.target.value })}
                                        placeholder="Building name, shop number, road, landmark"
                                    />
                                </div>
                                <div className="portal-form-grid portal-form-grid-3">
                                    <div>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px', display: 'block' }}>City *</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            style={{ fontWeight: 700 }}
                                            value={editPortalOrder.customer_city || ''}
                                            onChange={(e) => setEditPortalOrder({ ...editPortalOrder, customer_city: e.target.value })}
                                            placeholder="City"
                                        />
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px', display: 'block' }}>State *</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            style={{ fontWeight: 700 }}
                                            value={editPortalOrder.customer_state || ''}
                                            onChange={(e) => setEditPortalOrder({ ...editPortalOrder, customer_state: e.target.value })}
                                            placeholder="State"
                                        />
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px', display: 'block' }}>Pincode *</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            style={{ fontWeight: 700 }}
                                            value={editPortalOrder.customer_pincode || ''}
                                            onChange={(e) => setEditPortalOrder({ ...editPortalOrder, customer_pincode: e.target.value })}
                                            placeholder="Pincode"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* 2. Courier & Tracking Details */}
                            <div style={{ background: '#FFFFFF', borderRadius: '10px', border: '1px solid #E2E8F0', padding: '16px', marginBottom: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#D97706', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <i className="bi bi-truck" /> 2. Courier & Dispatch Details
                                </div>
                                <div className="portal-form-grid portal-form-grid-2">
                                    <div>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px', display: 'block' }}>Courier Partner Name</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            style={{ fontWeight: 700 }}
                                            value={editPortalOrder.courier_name || ''}
                                            onChange={(e) => setEditPortalOrder({ ...editPortalOrder, courier_name: e.target.value })}
                                            placeholder="e.g. DTDC, Shree Maruti, Delhivery"
                                        />
                                    </div>
                                    <div>
                                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px', display: 'block' }}>AWB / Consignment / Tracking No</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            style={{ fontWeight: 700, fontFamily: 'monospace' }}
                                            value={editPortalOrder.tracking_number || ''}
                                            onChange={(e) => setEditPortalOrder({ ...editPortalOrder, tracking_number: e.target.value })}
                                            placeholder="Tracking / Consignment Number"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* 3. Products & Pricing (Tally Voucher Table) */}
                            <div style={{ background: '#FFFFFF', borderRadius: '10px', border: '1px solid #E2E8F0', padding: '16px', marginBottom: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                                <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span><i className="bi bi-table" /> 3. Product Items & Prices (Tally Entry)</span>
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-success"
                                        onClick={handleAddPortalItem}
                                        style={{ fontWeight: 700, fontSize: '0.78rem' }}
                                    >
                                        <i className="bi bi-plus-circle" /> Add Product Item
                                    </button>
                                </div>

                                {(() => {
                                    const items = editPortalOrder.order_items || [];
                                    const calculatedSubtotal = items.reduce((sum, item) => sum + (Number(item.price || 0) * Number(item.quantity || 1)), 0);
                                    const fee = Math.max(0, Number(editPortalOrder.delivery_fee) || 0);
                                    const grandTotal = calculatedSubtotal + fee;

                                    return (
                                        <>
                                            <div className="table-responsive portal-table-wrap" style={{ marginBottom: '12px' }}>
                                                <table className="table table-bordered table-sm align-middle mb-0" style={{ fontSize: '0.85rem' }}>
                                                    <thead style={{ background: '#F1F5F9' }}>
                                                        <tr>
                                                            <th style={{ width: '40px', textAlign: 'center' }}>#</th>
                                                            <th>Item Name / Description</th>
                                                            <th style={{ width: '120px' }}>SKU</th>
                                                            <th style={{ width: '90px', textAlign: 'center' }}>Qty</th>
                                                            <th style={{ width: '120px', textAlign: 'right' }}>Rate (₹)</th>
                                                            <th style={{ width: '130px', textAlign: 'right' }}>Amount (₹)</th>
                                                            <th style={{ width: '50px', textAlign: 'center' }}></th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {items.map((item, idx) => {
                                                            const qty = Number(item.quantity || 1);
                                                            const price = Number(item.price || 0);
                                                            const lineTotal = qty * price;
                                                            return (
                                                                <tr key={item.id || idx}>
                                                                    <td style={{ textAlign: 'center', fontWeight: 700, color: '#64748B' }}>{idx + 1}</td>
                                                                    <td>
                                                                        <input
                                                                            type="text"
                                                                            className="form-control form-control-sm"
                                                                            style={{ fontWeight: 600 }}
                                                                            value={item.name || ''}
                                                                            onChange={(e) => handlePortalItemChange(idx, 'name', e.target.value)}
                                                                            placeholder="Item Name / Description"
                                                                        />
                                                                    </td>
                                                                    <td>
                                                                        <input
                                                                            type="text"
                                                                            className="form-control form-control-sm"
                                                                            style={{ fontSize: '0.78rem' }}
                                                                            value={item.sku || ''}
                                                                            onChange={(e) => handlePortalItemChange(idx, 'sku', e.target.value)}
                                                                            placeholder="SKU"
                                                                        />
                                                                    </td>
                                                                    <td>
                                                                        <input
                                                                            type="number"
                                                                            min="1"
                                                                            className="form-control form-control-sm text-center"
                                                                            style={{ fontWeight: 700 }}
                                                                            value={item.quantity}
                                                                            onChange={(e) => handlePortalItemChange(idx, 'quantity', e.target.value)}
                                                                        />
                                                                    </td>
                                                                    <td>
                                                                        <input
                                                                            type="number"
                                                                            step="0.01"
                                                                            min="0"
                                                                            className="form-control form-control-sm text-end"
                                                                            style={{ fontWeight: 700 }}
                                                                            value={item.price}
                                                                            onChange={(e) => handlePortalItemChange(idx, 'price', e.target.value)}
                                                                        />
                                                                    </td>
                                                                    <td style={{ textAlign: 'right', fontWeight: 800, color: '#0F172A' }}>
                                                                        ₹{lineTotal.toFixed(2)}
                                                                    </td>
                                                                    <td style={{ textAlign: 'center' }}>
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-link text-danger p-0"
                                                                            onClick={() => handleRemovePortalItem(idx)}
                                                                            title="Delete item row"
                                                                        >
                                                                            <i className="bi bi-trash-fill" />
                                                                        </button>
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>

                                            {/* 4. Shipping & Totals Bar */}
                                            <div className="portal-totals-bar portal-form-grid-totals">
                                                <div>
                                                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#4B5563', marginBottom: '4px' }}>Shipping Charges (Delivery Fee):</div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                            <span style={{ fontWeight: 800 }}>₹</span>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                className="form-control form-control-sm"
                                                                style={{ width: '85px', fontWeight: 800 }}
                                                                value={editPortalOrder.delivery_fee}
                                                                onChange={(e) => setEditPortalOrder({ ...editPortalOrder, delivery_fee: Math.max(0, Number(e.target.value) || 0) })}
                                                            />
                                                        </div>
                                                        <div style={{ display: 'flex', gap: '4px' }}>
                                                            {[0, 50, 70, 80, 100, 150].map(amt => (
                                                                <button
                                                                    key={amt}
                                                                    type="button"
                                                                    className="btn btn-xs"
                                                                    style={{
                                                                        padding: '2px 8px',
                                                                        fontSize: '0.75rem',
                                                                        borderRadius: '4px',
                                                                        background: Number(editPortalOrder.delivery_fee) === amt ? '#1D4ED8' : '#FFFFFF',
                                                                        color: Number(editPortalOrder.delivery_fee) === amt ? '#FFFFFF' : '#1E40AF',
                                                                        border: '1px solid #93C5FD',
                                                                        fontWeight: 700,
                                                                        cursor: 'pointer'
                                                                    }}
                                                                    onClick={() => setEditPortalOrder({ ...editPortalOrder, delivery_fee: amt })}
                                                                >
                                                                    {amt === 0 ? 'Free' : `₹${amt}`}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                    <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '8px', fontStyle: 'italic' }}>
                                                        <strong>In Words:</strong> {numberToIndianWords(grandTotal)}
                                                    </div>
                                                </div>

                                                <div style={{ borderLeft: '1px dashed #CBD5E1', paddingLeft: '16px' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px' }}>
                                                        <span style={{ color: '#64748B' }}>Subtotal (Goods):</span>
                                                        <span style={{ fontWeight: 700 }}>₹{calculatedSubtotal.toFixed(2)}</span>
                                                    </div>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '6px' }}>
                                                        <span style={{ color: '#1E40AF', fontWeight: 600 }}>Shipping Fee:</span>
                                                        <span style={{ color: '#1E40AF', fontWeight: 700 }}>₹{fee.toFixed(2)}</span>
                                                    </div>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.05rem', fontWeight: 900, borderTop: '2px solid #0F172A', paddingTop: '6px' }}>
                                                        <span>GRAND TOTAL:</span>
                                                        <span style={{ color: '#059669' }}>₹{grandTotal.toFixed(2)}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* Modal Footer Actions */}
                        <div className="admin-modal__foot" style={{ flexShrink: 0, padding: '12px 20px', background: '#FFFFFF', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                {editPortalOrder.status !== 'cancelled' ? (
                                    <button
                                        type="button"
                                        className="btn btn-outline-danger btn-sm"
                                        style={{ fontWeight: 700 }}
                                        onClick={() => handleCancelOrder(editPortalOrder)}
                                        title="Cancel / Reject this order"
                                    >
                                        <i className="bi bi-x-circle" /> Reject Order
                                    </button>
                                ) : (
                                    <span style={{ fontSize: '0.8rem', color: '#DC2626', fontWeight: 800, padding: '4px 8px', background: '#FEE2E2', borderRadius: '4px' }}>
                                        Cancelled
                                    </span>
                                )}
                                <button
                                    type="button"
                                    className="btn btn-outline-danger btn-sm"
                                    style={{ fontWeight: 700 }}
                                    onClick={() => handleDeleteOrder(editPortalOrder)}
                                    title="Permanently Delete this order"
                                >
                                    <i className="bi bi-trash" /> Delete Order
                                </button>
                            </div>

                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => setEditPortalOrder(null)}
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-success"
                                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    onClick={() => handleSaveEditPortal()}
                                    disabled={savingEditPortal}
                                >
                                    <i className="bi bi-save" /> {savingEditPortal ? 'Saving...' : 'Save Changes'}
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-outline-success"
                                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    onClick={() => handleSaveEditPortal({ andPrint: 'challan' })}
                                    disabled={savingEditPortal}
                                    title="Save and preview clean Delivery Challan"
                                >
                                    <i className="bi bi-file-earmark-text" /> Save & Print Challan
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-outline-dark"
                                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    onClick={() => handleSaveEditPortal({ andPrint: 'label' })}
                                    disabled={savingEditPortal}
                                    title="Save and preview clean Shipping Label"
                                >
                                    <i className="bi bi-printer" /> Save & Print Label
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-outline-primary"
                                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    onClick={() => handleSaveEditPortal({ andPrint: 'invoice' })}
                                    disabled={savingEditPortal}
                                    title="Save and preview clean Tax Invoice (Tally style)"
                                >
                                    <i className="bi bi-file-earmark-spreadsheet" /> Save & Print Invoice
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* ── TALLY STYLE TAX INVOICE MODAL (FULLY EDITABLE) ── */}
            {taxInvoiceData && createPortal(
                <div
                    className="admin-modal-overlay"
                    style={{ overflowY: 'auto', padding: '16px', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}
                    onClick={(e) => { if (e.target === e.currentTarget) setTaxInvoiceData(null) }}
                >
                    <div
                        className="admin-modal"
                        style={{
                            maxWidth: '920px',
                            width: '100%',
                            maxHeight: '94vh',
                            display: 'flex',
                            flexDirection: 'column',
                            borderRadius: '14px',
                            overflow: 'hidden',
                            boxShadow: '0 25px 60px rgba(0,0,0,0.35)',
                            margin: 'auto'
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Head */}
                        <div className="admin-modal__head no-print" style={{ flexShrink: 0, padding: '12px 20px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <i className="bi bi-file-earmark-spreadsheet-fill" style={{ color: '#1E40AF' }} />
                                    Tax Invoice (Tally Style GST Bill)
                                </h3>
                                <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: '2px' }}>
                                    Click any field below to edit (Party PAN, Aadhaar, GSTIN, HSN, Quantities, Rates) like Tally, then Print or Save PDF.
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-warning"
                                    onClick={() => {
                                        const ord = orders.find(o => o.id === taxInvoiceData.order_id) || selectedOrder;
                                        if (ord) {
                                            setTaxInvoiceData(null);
                                            openEditPortal(ord);
                                        }
                                    }}
                                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    title="Open Tally-style portal to edit customer address, courier, and prices"
                                >
                                    <i className="bi bi-pencil-square" /> Edit in Billing Portal
                                </button>
                                <button className="close-btn" onClick={() => setTaxInvoiceData(null)}>
                                    <i className="bi bi-x-lg" />
                                </button>
                            </div>
                        </div>

                        {/* Top Interactive Controls Toolbar */}
                        <div className="no-print" style={{ flexShrink: 0, background: '#EFF6FF', borderBottom: '1px solid #BFDBFE', padding: '10px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className="btn btn-sm"
                                    style={{ background: '#1E40AF', color: '#FFFFFF', fontWeight: 700, fontSize: '0.8rem' }}
                                    onClick={() => {
                                        const newItem = {
                                            id: Date.now(),
                                            description: '',
                                            hsn: '8301',
                                            qty: 1,
                                            unit: 'Pcs',
                                            price: 0,
                                            cgst_rate: 9.00,
                                            sgst_rate: 9.00
                                        };
                                        setTaxInvoiceData({ ...taxInvoiceData, items: [...(taxInvoiceData.items || []), newItem] });
                                    }}
                                >
                                    <i className="bi bi-plus-circle" /> Add Item
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary"
                                    style={{ fontWeight: 700, fontSize: '0.8rem' }}
                                    onClick={() => {
                                        setTaxInvoiceData({
                                            ...taxInvoiceData,
                                            shipped_name: taxInvoiceData.billed_name,
                                            shipped_address: taxInvoiceData.billed_address,
                                            shipped_pan: taxInvoiceData.billed_pan,
                                            shipped_email: taxInvoiceData.billed_email,
                                            shipped_mobile: taxInvoiceData.billed_mobile,
                                            shipped_aadhaar: taxInvoiceData.billed_aadhaar,
                                            shipped_gstin: taxInvoiceData.billed_gstin
                                        });
                                    }}
                                    title="Copy Billed To details to Shipped To"
                                >
                                    <i className="bi bi-arrow-repeat" /> Copy Billed to Shipped
                                </button>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', fontWeight: 700, color: '#1E3A8A' }}>
                                    <span>Shipping (₹):</span>
                                    <input
                                        type="number"
                                        min="0"
                                        style={{ width: '70px', padding: '2px 6px', borderRadius: '4px', border: '1px solid #93C5FD', fontWeight: 800 }}
                                        value={taxInvoiceData.shipping_charge}
                                        onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, shipping_charge: Math.max(0, Number(e.target.value) || 0) })}
                                    />
                                </div>
                                <div style={{ display: 'flex', gap: '3px' }}>
                                    {[18, 28, 5, 0].map(tax => (
                                        <button
                                            key={tax}
                                            type="button"
                                            className="btn btn-xs"
                                            style={{ padding: '2px 6px', fontSize: '0.72rem', background: '#FFFFFF', border: '1px solid #93C5FD', color: '#1E40AF', fontWeight: 700 }}
                                            onClick={() => {
                                                const half = tax / 2;
                                                const updated = (taxInvoiceData.items || []).map(it => ({ ...it, cgst_rate: half, sgst_rate: half }));
                                                setTaxInvoiceData({ ...taxInvoiceData, items: updated });
                                            }}
                                        >
                                            {tax}% GST
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                style={{ background: '#059669', borderColor: '#059669', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                onClick={handlePrintTaxInvoice}
                            >
                                <i className="bi bi-printer-fill" /> Print Tax Invoice / Save PDF
                            </button>
                        </div>

                        {/* Modal Body: Scrollable Document Area */}
                        <div className="admin-modal__body preview-modal-body" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '20px', background: '#F1F5F9' }}>
                            <div className="preview-document-scroll">
                            {(() => {
                                const calc = calculateTaxInvoiceTotals(taxInvoiceData);
                                const cellBorder = '1px solid #000000';
                                const rowInputStyle = {
                                    width: '100%',
                                    border: '1px solid transparent',
                                    borderRadius: '2px',
                                    background: 'transparent',
                                    padding: '2px 3px',
                                    fontSize: '10.5px',
                                    color: '#000000',
                                    outline: 'none',
                                    fontFamily: 'inherit'
                                };

                                return (
                                    <div
                                        className="tally-invoice-printable"
                                        id="printable-tally-invoice"
                                        style={{
                                            background: '#FFFFFF',
                                            border: '1.5px solid #000000',
                                            padding: '14px 18px',
                                            color: '#000000',
                                            fontFamily: 'Arial, sans-serif',
                                            fontSize: '11px',
                                            lineHeight: '1.28',
                                            boxShadow: '0 4px 14px rgba(0,0,0,0.08)',
                                            margin: '0 auto',
                                            maxWidth: '820px'
                                        }}
                                    >
                                        {/* 1. Top Header Row: GSTIN (Left) | TAX INVOICE (Center) | Copy (Right) */}
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', paddingBottom: '6px', borderBottom: '1px solid #000000' }}>
                                            <div style={{ fontSize: '11px', fontWeight: 700, display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                                <span style={{ marginRight: '4px', flexShrink: 0 }}>GSTIN :</span>
                                                <input
                                                    style={{ border: 'none', borderBottom: '1px dashed #9CA3AF', fontWeight: 800, fontFamily: 'monospace', fontSize: '11px', width: '160px', background: 'transparent' }}
                                                    value={taxInvoiceData.seller_gstin}
                                                    onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, seller_gstin: e.target.value.toUpperCase() })}
                                                />
                                            </div>
                                            <div style={{ textAlign: 'center', fontSize: '16px', fontWeight: 900, letterSpacing: '1px', textTransform: 'uppercase', padding: '0 10px' }}>
                                                TAX INVOICE
                                            </div>
                                            <div style={{ textAlign: 'right', fontSize: '10px', fontStyle: 'italic', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                                <input
                                                    style={{ border: 'none', borderBottom: '1px dashed #9CA3AF', fontSize: '10px', textAlign: 'right', fontStyle: 'italic', width: '100px', background: 'transparent' }}
                                                    value={taxInvoiceData.copy_type}
                                                    onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, copy_type: e.target.value })}
                                                />
                                            </div>
                                        </div>

                                        {/* 2. Company Name & Contact Header */}
                                        <div style={{ textAlign: 'center', padding: '6px 0 8px 0' }}>
                                            <input
                                                style={{ width: '100%', textAlign: 'center', fontSize: '18px', fontWeight: 900, border: 'none', borderBottom: '1px dashed #E2E8F0', color: '#000000', background: 'transparent', letterSpacing: '0.5px' }}
                                                value={taxInvoiceData.seller_name}
                                                onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, seller_name: e.target.value })}
                                            />
                                            <input
                                                style={{ width: '100%', textAlign: 'center', fontSize: '10px', border: 'none', borderBottom: '1px dashed #E2E8F0', color: '#374151', background: 'transparent', marginTop: '2px' }}
                                                value={taxInvoiceData.seller_address}
                                                onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, seller_address: e.target.value })}
                                            />
                                            <input
                                                style={{ width: '100%', textAlign: 'center', fontSize: '10px', border: 'none', borderBottom: '1px dashed #E2E8F0', color: '#374151', background: 'transparent', marginTop: '2px' }}
                                                value={taxInvoiceData.seller_contact}
                                                onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, seller_contact: e.target.value })}
                                            />
                                        </div>

                                        {/* 3. Upper Meta Box (Invoice No, Date, etc.) */}
                                        <div style={{ borderTop: '1px solid #000000', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                                            <div style={{ borderRight: '1px solid #000000', padding: '4px 8px', fontSize: '10px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '3px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '105px', flexShrink: 0 }}>Invoice No.</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #9CA3AF', fontWeight: 800, fontFamily: 'monospace', fontSize: '10.5px', background: 'transparent' }} value={taxInvoiceData.invoice_no} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, invoice_no: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '3px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '105px', flexShrink: 0 }}>Dated</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #9CA3AF', fontSize: '10px', background: 'transparent' }} value={taxInvoiceData.invoice_date} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, invoice_date: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '3px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '105px', flexShrink: 0 }}>Place of Supply</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #9CA3AF', fontSize: '10px', background: 'transparent' }} value={taxInvoiceData.place_of_supply} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, place_of_supply: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '105px', flexShrink: 0 }}>Reverse Charge</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #9CA3AF', fontSize: '10px', background: 'transparent' }} value={taxInvoiceData.reverse_charge} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, reverse_charge: e.target.value })} />
                                                </div>
                                            </div>

                                            <div style={{ padding: '4px 8px', fontSize: '10px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '3px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '125px', flexShrink: 0 }}>Sale Type</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #9CA3AF', fontSize: '10px', background: 'transparent' }} value={taxInvoiceData.sale_type} placeholder="Interstate / Local" onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, sale_type: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '3px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '125px', flexShrink: 0 }}>Commodity Tr. Code</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #9CA3AF', fontSize: '10px', background: 'transparent' }} value={taxInvoiceData.commodity_code} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, commodity_code: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '125px', flexShrink: 0 }}>Party IR Code</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #9CA3AF', fontSize: '10px', background: 'transparent' }} value={taxInvoiceData.party_ir_code} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, party_ir_code: e.target.value })} />
                                                </div>
                                            </div>
                                        </div>

                                        {/* 4. Party Details Box (Billed To vs Shipped To) */}
                                        <div style={{ borderTop: '1px solid #000000', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                                            {/* Billed To */}
                                            <div style={{ borderRight: '1px solid #000000', padding: '5px 8px', fontSize: '10px' }}>
                                                <div style={{ fontWeight: 800, textDecoration: 'underline', marginBottom: '3px' }}>
                                                    Billed to :
                                                </div>
                                                <input
                                                    style={{ width: '100%', fontWeight: 800, fontSize: '11px', border: 'none', borderBottom: '1px dashed #CBD5E1', marginBottom: '2px', background: 'transparent' }}
                                                    placeholder="Party Name (e.g. Smiley N Trader Delhi)"
                                                    value={taxInvoiceData.billed_name}
                                                    onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, billed_name: e.target.value })}
                                                />
                                                <textarea
                                                    rows="2"
                                                    style={{ width: '100%', fontSize: '10px', border: 'none', borderBottom: '1px dashed #CBD5E1', resize: 'vertical', lineHeight: 1.25, background: 'transparent', marginBottom: '4px' }}
                                                    placeholder="Party Full Address"
                                                    value={taxInvoiceData.billed_address}
                                                    onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, billed_address: e.target.value })}
                                                />
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '2px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0 }}>Party PAN</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', textTransform: 'uppercase', fontFamily: 'monospace', fontWeight: 700, fontSize: '10px', background: 'transparent' }} placeholder="DFVPG0717K" value={taxInvoiceData.billed_pan} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, billed_pan: e.target.value.toUpperCase() })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '2px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0 }}>Party E-Mail ID</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', fontSize: '10px', background: 'transparent' }} placeholder="" value={taxInvoiceData.billed_email} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, billed_email: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '2px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0 }}>Party Mobile No</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', fontWeight: 600, fontSize: '10px', background: 'transparent' }} placeholder="+91 87500 12909" value={taxInvoiceData.billed_mobile} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, billed_mobile: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '2px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0 }}>Party AadhaarNo</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', fontSize: '10px', background: 'transparent' }} placeholder="" value={taxInvoiceData.billed_aadhaar} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, billed_aadhaar: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0, fontWeight: 700 }}>GSTIN / UIN</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', fontWeight: 800, textTransform: 'uppercase', fontFamily: 'monospace', fontSize: '10px', background: 'transparent' }} placeholder="07DFVPG0717K1Z4" value={taxInvoiceData.billed_gstin} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, billed_gstin: e.target.value.toUpperCase() })} />
                                                </div>
                                            </div>

                                            {/* Shipped To */}
                                            <div style={{ padding: '5px 8px', fontSize: '10px' }}>
                                                <div style={{ fontWeight: 800, textDecoration: 'underline', marginBottom: '3px' }}>
                                                    Shipped to :
                                                </div>
                                                <input
                                                    style={{ width: '100%', fontWeight: 800, fontSize: '11px', border: 'none', borderBottom: '1px dashed #CBD5E1', marginBottom: '2px', background: 'transparent' }}
                                                    placeholder="Consignee Name (e.g. Smiley N Trader Delhi)"
                                                    value={taxInvoiceData.shipped_name}
                                                    onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, shipped_name: e.target.value })}
                                                />
                                                <textarea
                                                    rows="2"
                                                    style={{ width: '100%', fontSize: '10px', border: 'none', borderBottom: '1px dashed #CBD5E1', resize: 'vertical', lineHeight: 1.25, background: 'transparent', marginBottom: '4px' }}
                                                    placeholder="Consignee Delivery Address"
                                                    value={taxInvoiceData.shipped_address}
                                                    onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, shipped_address: e.target.value })}
                                                />
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '2px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0 }}>Party PAN</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', textTransform: 'uppercase', fontFamily: 'monospace', fontWeight: 700, fontSize: '10px', background: 'transparent' }} placeholder="DFVPG0717K" value={taxInvoiceData.shipped_pan} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, shipped_pan: e.target.value.toUpperCase() })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '2px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0 }}>Party E-Mail ID</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', fontSize: '10px', background: 'transparent' }} placeholder="" value={taxInvoiceData.shipped_email} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, shipped_email: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '2px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0 }}>Party Mobile No</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', fontWeight: 600, fontSize: '10px', background: 'transparent' }} placeholder="+91 87500 12909" value={taxInvoiceData.shipped_mobile} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, shipped_mobile: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '2px', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0 }}>Party AadhaarNo</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', fontSize: '10px', background: 'transparent' }} placeholder="" value={taxInvoiceData.shipped_aadhaar} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, shipped_aadhaar: e.target.value })} />
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                                    <span style={{ width: '95px', flexShrink: 0, fontWeight: 700 }}>GSTIN / UIN</span>
                                                    <span style={{ width: '12px', flexShrink: 0, textAlign: 'center', fontWeight: 700 }}>:</span>
                                                    <input style={{ flex: 1, minWidth: 0, border: 'none', borderBottom: '1px dashed #CBD5E1', fontWeight: 800, textTransform: 'uppercase', fontFamily: 'monospace', fontSize: '10px', background: 'transparent' }} placeholder="07DFVPG0717K1Z4" value={taxInvoiceData.shipped_gstin} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, shipped_gstin: e.target.value.toUpperCase() })} />
                                                </div>
                                            </div>
                                        </div>

                                        {/* 5. Main Line Items Table */}
                                        <table style={{ width: '100%', borderCollapse: 'collapse', borderTop: '1px solid #000000', margin: 0 }}>
                                            <thead>
                                                <tr>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '28px', textAlign: 'center', fontSize: '9.5px' }}>S.N.</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', textAlign: 'left', fontSize: '9.5px' }}>Description of Goods</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '65px', textAlign: 'center', fontSize: '9.5px' }}>HSN/SAC Code</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '45px', textAlign: 'center', fontSize: '9.5px' }}>Qty.</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '35px', textAlign: 'center', fontSize: '9.5px' }}>Unit</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '60px', textAlign: 'right', fontSize: '9.5px' }}>Price</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '48px', textAlign: 'right', fontSize: '9.5px' }}>CGST Rate</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '58px', textAlign: 'right', fontSize: '9.5px' }}>CGST Amount</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '48px', textAlign: 'right', fontSize: '9.5px' }}>SGST Rate</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '58px', textAlign: 'right', fontSize: '9.5px' }}>SGST Amount</th>
                                                    <th style={{ border: cellBorder, borderTop: 'none', width: '75px', textAlign: 'right', fontSize: '9.5px' }}>Amount(₹)</th>
                                                    <th className="no-print" style={{ border: cellBorder, borderTop: 'none', width: '24px' }}></th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {calc.itemsWithTax.map((it, idx) => (
                                                    <tr key={it.id || idx}>
                                                        <td style={{ border: cellBorder, textAlign: 'center', fontSize: '10px' }}>{idx + 1}.</td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px' }}>
                                                            <input
                                                                style={{ ...rowInputStyle, fontWeight: 700 }}
                                                                value={it.description}
                                                                placeholder="Item description"
                                                                onChange={(e) => {
                                                                    const updated = [...taxInvoiceData.items];
                                                                    updated[idx] = { ...updated[idx], description: e.target.value };
                                                                    setTaxInvoiceData({ ...taxInvoiceData, items: updated });
                                                                }}
                                                            />
                                                        </td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'center' }}>
                                                            <input
                                                                style={{ ...rowInputStyle, textAlign: 'center', fontFamily: 'monospace' }}
                                                                value={it.hsn}
                                                                placeholder="HSN"
                                                                onChange={(e) => {
                                                                    const updated = [...taxInvoiceData.items];
                                                                    updated[idx] = { ...updated[idx], hsn: e.target.value };
                                                                    setTaxInvoiceData({ ...taxInvoiceData, items: updated });
                                                                }}
                                                            />
                                                        </td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'center' }}>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                style={{ ...rowInputStyle, textAlign: 'center', fontWeight: 700 }}
                                                                value={it.qty}
                                                                onChange={(e) => {
                                                                    const updated = [...taxInvoiceData.items];
                                                                    updated[idx] = { ...updated[idx], qty: e.target.value };
                                                                    setTaxInvoiceData({ ...taxInvoiceData, items: updated });
                                                                }}
                                                            />
                                                        </td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'center' }}>
                                                            <input
                                                                style={{ ...rowInputStyle, textAlign: 'center' }}
                                                                value={it.unit || 'Pcs'}
                                                                onChange={(e) => {
                                                                    const updated = [...taxInvoiceData.items];
                                                                    updated[idx] = { ...updated[idx], unit: e.target.value };
                                                                    setTaxInvoiceData({ ...taxInvoiceData, items: updated });
                                                                }}
                                                            />
                                                        </td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                style={{ ...rowInputStyle, textAlign: 'right' }}
                                                                value={it.price}
                                                                onChange={(e) => {
                                                                    const updated = [...taxInvoiceData.items];
                                                                    updated[idx] = { ...updated[idx], price: e.target.value };
                                                                    setTaxInvoiceData({ ...taxInvoiceData, items: updated });
                                                                }}
                                                            />
                                                        </td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                                                                <input
                                                                    type="number"
                                                                    step="0.01"
                                                                    style={{ ...rowInputStyle, width: '36px', textAlign: 'right' }}
                                                                    value={it.cgst_rate}
                                                                    onChange={(e) => {
                                                                        const updated = [...taxInvoiceData.items];
                                                                        updated[idx] = { ...updated[idx], cgst_rate: e.target.value };
                                                                        setTaxInvoiceData({ ...taxInvoiceData, items: updated });
                                                                    }}
                                                                />
                                                                <span>%</span>
                                                            </div>
                                                        </td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right', fontWeight: 600 }}>
                                                            {it.cgstAmt.toFixed(2)}
                                                        </td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                                                                <input
                                                                    type="number"
                                                                    step="0.01"
                                                                    style={{ ...rowInputStyle, width: '36px', textAlign: 'right' }}
                                                                    value={it.sgst_rate}
                                                                    onChange={(e) => {
                                                                        const updated = [...taxInvoiceData.items];
                                                                        updated[idx] = { ...updated[idx], sgst_rate: e.target.value };
                                                                        setTaxInvoiceData({ ...taxInvoiceData, items: updated });
                                                                    }}
                                                                />
                                                                <span>%</span>
                                                            </div>
                                                        </td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right', fontWeight: 600 }}>
                                                            {it.sgstAmt.toFixed(2)}
                                                        </td>
                                                        <td style={{ border: cellBorder, padding: '2px 6px', textAlign: 'right', fontWeight: 700 }}>
                                                            {it.lineTotal.toFixed(2)}
                                                        </td>
                                                        <td className="no-print" style={{ border: cellBorder, textAlign: 'center', padding: '0 2px' }}>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const updated = [...taxInvoiceData.items];
                                                                    updated.splice(idx, 1);
                                                                    setTaxInvoiceData({ ...taxInvoiceData, items: updated });
                                                                }}
                                                                style={{ border: 'none', background: 'transparent', color: '#EF4444', cursor: 'pointer', padding: 0, fontSize: '12px' }}
                                                                title="Delete Item"
                                                            >
                                                                ✕
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}

                                                {/* Shipping Charge Row if Present */}
                                                {calc.shippingCharge > 0 && (
                                                    <tr>
                                                        <td style={{ border: cellBorder, textAlign: 'center', fontSize: '10px' }}>-</td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', fontWeight: 600 }}>Shipping & Handling / Courier Freight</td>
                                                        <td style={{ border: cellBorder, textAlign: 'center' }}>9968</td>
                                                        <td style={{ border: cellBorder, textAlign: 'center' }}>1</td>
                                                        <td style={{ border: cellBorder, textAlign: 'center' }}>Pcs</td>
                                                        <td style={{ border: cellBorder, textAlign: 'right' }}>{calc.shippingCharge.toFixed(2)}</td>
                                                        <td style={{ border: cellBorder, textAlign: 'right' }}>0.00 %</td>
                                                        <td style={{ border: cellBorder, textAlign: 'right' }}>0.00</td>
                                                        <td style={{ border: cellBorder, textAlign: 'right' }}>0.00 %</td>
                                                        <td style={{ border: cellBorder, textAlign: 'right' }}>0.00</td>
                                                        <td style={{ border: cellBorder, textAlign: 'right', fontWeight: 700 }}>{calc.shippingCharge.toFixed(2)}</td>
                                                        <td className="no-print" style={{ border: cellBorder }}></td>
                                                    </tr>
                                                )}

                                                {/* Grand Total Row Matching Image */}
                                                <tr style={{ fontWeight: 800 }}>
                                                    <td colSpan="3" style={{ border: cellBorder, textAlign: 'right', padding: '3px 8px' }}>
                                                        Grand Total
                                                    </td>
                                                    <td colSpan="2" style={{ border: cellBorder, textAlign: 'center', padding: '3px 4px' }}>
                                                        {calc.totalQty.toFixed(2)} Pcs.
                                                    </td>
                                                    <td colSpan="5" style={{ border: cellBorder, textAlign: 'right', padding: '3px 6px' }}>
                                                        ₹
                                                    </td>
                                                    <td style={{ border: cellBorder, textAlign: 'right', padding: '3px 6px', fontSize: '11px', fontWeight: 900 }}>
                                                        {calc.grandTotal.toFixed(2)}
                                                    </td>
                                                    <td className="no-print" style={{ border: cellBorder }}></td>
                                                </tr>
                                            </tbody>
                                        </table>

                                        {/* 6. HSN/SAC Tax Summary Table Matching Image */}
                                        <div style={{ marginTop: '4px', width: '60%' }}>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
                                                <thead>
                                                    <tr style={{ background: 'transparent' }}>
                                                        <th style={{ border: cellBorder, padding: '2px 4px', textAlign: 'left' }}>HSN/SAC</th>
                                                        <th style={{ border: cellBorder, padding: '2px 4px', textAlign: 'center' }}>Tax Rate</th>
                                                        <th style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>Taxable Amt.</th>
                                                        <th style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>CGST Amt.</th>
                                                        <th style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>SGST Amt.</th>
                                                        <th style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>Total Tax</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {calc.hsnGroups.map((grp, gidx) => (
                                                        <tr key={gidx}>
                                                            <td style={{ border: cellBorder, padding: '2px 4px' }}>{grp.hsn}</td>
                                                            <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'center' }}>{grp.taxRate}</td>
                                                            <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>{grp.taxableAmt.toFixed(2)}</td>
                                                            <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>{grp.cgstAmt.toFixed(2)}</td>
                                                            <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>{grp.sgstAmt.toFixed(2)}</td>
                                                            <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right', fontWeight: 700 }}>{grp.totalTax.toFixed(2)}</td>
                                                        </tr>
                                                    ))}
                                                    <tr style={{ fontWeight: 800 }}>
                                                        <td style={{ border: cellBorder, padding: '2px 4px' }}>Total</td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px' }}></td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>{calc.totalTaxable.toFixed(2)}</td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>{calc.totalCgst.toFixed(2)}</td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>{calc.totalSgst.toFixed(2)}</td>
                                                        <td style={{ border: cellBorder, padding: '2px 4px', textAlign: 'right' }}>{(calc.totalCgst + calc.totalSgst).toFixed(2)}</td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* 7. Amount in Words Matching Image */}
                                        <div style={{ marginTop: '8px', fontSize: '11px', fontWeight: 800 }}>
                                            Rupees {numberToIndianWords(Math.round(calc.grandTotal))}
                                        </div>

                                        {/* 8. Declaration Box Matching Image */}
                                        <div style={{ borderTop: '1px solid #000000', marginTop: '6px', paddingTop: '4px', textAlign: 'center' }}>
                                            <div style={{ fontWeight: 800, textDecoration: 'underline', fontSize: '10.5px', marginBottom: '2px' }}>
                                                Declaration
                                            </div>
                                            <textarea
                                                rows="2"
                                                style={{ width: '100%', fontSize: '9px', textAlign: 'center', border: 'none', background: 'transparent', resize: 'vertical', lineHeight: 1.25, color: '#222' }}
                                                value={taxInvoiceData.declaration_line1}
                                                onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, declaration_line1: e.target.value })}
                                            />
                                            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '2px' }}>
                                                <input
                                                    style={{ width: '140px', fontSize: '9px', textAlign: 'center', border: 'none', background: 'transparent', fontWeight: 600 }}
                                                    value={taxInvoiceData.declaration_line2}
                                                    onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, declaration_line2: e.target.value })}
                                                />
                                            </div>
                                        </div>

                                        {/* 9. Bank Details Box Matching Image */}
                                        <div style={{ borderTop: '1px solid #000000', marginTop: '4px', padding: '4px 2px', fontSize: '10px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' }}>
                                            <strong style={{ whiteSpace: 'nowrap' }}>Bank Details :</strong>
                                            <span style={{ display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                                Bank Name :&nbsp;
                                                <input style={{ border: 'none', borderBottom: '1px dashed #999', width: '110px', fontSize: '10px', fontWeight: 700, background: 'transparent' }} value={taxInvoiceData.bank_name} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, bank_name: e.target.value })} />
                                            </span>,
                                            <span style={{ display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                                &nbsp;IFSC :&nbsp;
                                                <input style={{ border: 'none', borderBottom: '1px dashed #999', width: '110px', fontSize: '10px', fontFamily: 'monospace', fontWeight: 700, background: 'transparent' }} value={taxInvoiceData.bank_ifsc} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, bank_ifsc: e.target.value })} />
                                            </span>,
                                            <span style={{ display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                                &nbsp;Account No.:&nbsp;
                                                <input style={{ border: 'none', borderBottom: '1px dashed #999', width: '140px', fontSize: '10px', fontFamily: 'monospace', fontWeight: 800, background: 'transparent' }} value={taxInvoiceData.bank_acc} onChange={(e) => setTaxInvoiceData({ ...taxInvoiceData, bank_acc: e.target.value })} />
                                            </span>
                                        </div>

                                        {/* 10. Footer Terms & Signatures Matching Image */}
                                        <div style={{ borderTop: '1px solid #000000', marginTop: '4px', paddingTop: '4px', display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', minHeight: '90px' }}>
                                            <div style={{ fontSize: '9px', color: '#111827', lineHeight: 1.35 }}>
                                                <div style={{ fontWeight: 800, textDecoration: 'underline' }}>Terms & Conditions</div>
                                                <div style={{ fontStyle: 'italic', fontWeight: 700 }}>E.& O.E.</div>
                                                <div>1. Goods once sold will not be taken back.</div>
                                                <div>2. Interest @ 18% p.a. will be charged if the payment is not made within the stipulated time.</div>
                                                <div>3. Subject to Delhi Jurisdiction only.</div>
                                            </div>

                                            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', paddingLeft: '8px', fontSize: '9.5px' }}>
                                                <div>Receiver's Signature : </div>
                                            </div>

                                            <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: '10.5px' }}>
                                                <div style={{ fontWeight: 800 }}>
                                                    For SMILEY N TRADERS (2026-27)
                                                </div>
                                                <div style={{ borderTop: '1px solid #000000', width: '150px', textAlign: 'center', paddingTop: '3px', fontWeight: 700, fontSize: '10px' }}>
                                                    Authorised Signatory
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}
                            </div>
                        </div>

                        {/* Modal Action Footer */}
                        <div className="no-print" style={{ flexShrink: 0, padding: '10px 20px', background: '#FFFFFF', borderTop: '1px solid #E2E8F0', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={() => setTaxInvoiceData(null)}
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                style={{ background: '#059669', borderColor: '#059669', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                                onClick={handlePrintTaxInvoice}
                            >
                                <i className="bi bi-printer-fill" /> Print Tax Invoice / Save PDF
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* ── RENAME MODAL ── */}
            {renameModal.open && createPortal(
                <div
                    className="admin-modal-overlay"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setRenameModal({ open: false, type: 'category', category: '', oldName: '', newName: '', count: 0 })
                    }}
                >
                    <div className="admin-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
                        <div className="admin-modal__head">
                            <h3>
                                <i className="bi bi-pencil-square" style={{ color: 'var(--primary-color)', marginRight: '8px' }} />
                                Rename {renameModal.type === 'category' ? 'Category' : 'Subcategory'}
                            </h3>
                            <button
                                className="close-btn"
                                onClick={() => setRenameModal({ open: false, type: 'category', category: '', oldName: '', newName: '', count: 0 })}
                            >
                                <i className="bi bi-x-lg" />
                            </button>
                        </div>
                        <form className="admin-modal__body" onSubmit={handleRenameSubmit}>
                            <div style={{ marginBottom: '16px', padding: '12px 14px', background: '#F8FAFC', borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '0.88rem' }}>
                                <div style={{ marginBottom: '6px' }}>
                                    <span style={{ color: '#64748B' }}>Current Name: </span>
                                    <strong>{renameModal.oldName}</strong>
                                    {renameModal.type === 'subcategory' && (
                                        <span style={{ marginLeft: '8px', color: '#64748B' }}>
                                            (Category: <strong>{renameModal.category}</strong>)
                                        </span>
                                    )}
                                </div>
                                <div style={{ color: 'var(--primary-color)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <i className="bi bi-info-circle-fill" />
                                    This will automatically update all {renameModal.count} associated products in the database.
                                </div>
                            </div>

                            <div className="form-group mb-3">
                                <label style={{ fontWeight: 600 }}>New {renameModal.type === 'category' ? 'Category' : 'Subcategory'} Name</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    value={renameModal.newName}
                                    onChange={e => setRenameModal({ ...renameModal, newName: e.target.value })}
                                    required
                                    autoFocus
                                    placeholder={`Enter new ${renameModal.type} name...`}
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => setRenameModal({ open: false, type: 'category', category: '', oldName: '', newName: '', count: 0 })}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={loading || !renameModal.newName.trim()}
                                >
                                    {loading ? 'Updating Products...' : 'Save & Update All Products'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* ── HERO SLIDE ADD / EDIT MODAL ── */}
            {showSlideModal && createPortal(
                <div
                    className="admin-modal-overlay"
                    onClick={(e) => { if (e.target === e.currentTarget) setShowSlideModal(false) }}
                >
                    <div className="admin-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '620px' }}>
                        <div className="admin-modal__head">
                            <h3>{editingSlideIndex !== null ? 'Edit Hero Slide' : 'Add Hero Slide from Product'}</h3>
                            <button className="close-btn" onClick={() => setShowSlideModal(false)}><i className="bi bi-x-lg" /></button>
                        </div>
                        <form className="admin-modal__body" onSubmit={handleSaveSlideForm}>
                            {/* Auto-fill from Catalog Search */}
                            <div className="form-group mb-3" style={{ background: '#F8FAFC', padding: '12px 16px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                                <label style={{ fontWeight: 700, fontSize: '0.85rem', color: '#1E293B', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                                    <i className="bi bi-magic" style={{ color: 'var(--primary-color)' }} /> Search & Select Product from Catalog (Auto-fills details):
                                </label>
                                <input
                                    type="text"
                                    className="form-control form-control-sm mb-2"
                                    placeholder="Type product name, category, or SKU to auto-fill..."
                                    value={slideSearchQuery}
                                    onChange={e => setSlideSearchQuery(e.target.value)}
                                />
                                {slideSearchQuery.trim() && (
                                    <div style={{ maxHeight: '180px', overflowY: 'auto', background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '6px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
                                        {products.filter(p =>
                                            p.name?.toLowerCase().includes(slideSearchQuery.toLowerCase()) ||
                                            p.sku?.toLowerCase().includes(slideSearchQuery.toLowerCase()) ||
                                            p.category?.toLowerCase().includes(slideSearchQuery.toLowerCase())
                                        ).slice(0, 5).map(prod => (
                                            <div
                                                key={prod.id}
                                                onClick={() => handleSelectProductForSlide(prod)}
                                                style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 12px', borderBottom: '1px solid #F1F5F9', cursor: 'pointer', transition: 'background 0.15s' }}
                                                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#EFF6FF'}
                                                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                            >
                                                <img src={formatImageUrl(prod.image_url)} alt="" width="32" height="32" style={{ objectFit: 'contain', borderRadius: '4px' }} onError={handleAdminImgError} />
                                                <div style={{ flex: 1, minWidth: 0, fontSize: '0.82rem' }}>
                                                    <strong>{prod.name}</strong> • ₹{prod.price} {prod.sku && `• SKU: ${prod.sku}`}
                                                </div>
                                                <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>Select</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="form-group mb-3">
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Slide Headline / Title (Supports Enter for multiple lines)</label>
                                <textarea
                                    className="form-control"
                                    rows="2"
                                    value={slideForm.title}
                                    onChange={e => setSlideForm({ ...slideForm, title: e.target.value })}
                                    placeholder="e.g. Luxury Leather &\nMetal Key Covers"
                                    required
                                />
                            </div>

                            <div className="form-group mb-3">
                                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Image URL</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    value={slideForm.image}
                                    onChange={e => setSlideForm({ ...slideForm, image: e.target.value })}
                                    placeholder="https://..."
                                    required
                                />
                                {slideForm.image && (
                                    <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <img src={formatImageUrl(slideForm.image)} alt="Preview" style={{ height: '60px', width: '60px', borderRadius: '6px', border: '1px solid #E5E7EB', objectFit: 'cover' }} onError={handleAdminImgError} />
                                        <span style={{ fontSize: '0.78rem', color: '#6B7280' }}>Image preview</span>
                                    </div>
                                )}
                            </div>

                            <div className="form-row mb-3" style={{ display: 'flex', gap: '12px' }}>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Linked Product ID</label>
                                    <input
                                        type="number"
                                        className="form-control"
                                        value={slideForm.productId || ''}
                                        onChange={e => setSlideForm({ ...slideForm, productId: e.target.value ? Number(e.target.value) : '' })}
                                        placeholder="e.g. 1"
                                    />
                                    <span style={{ fontSize: '0.72rem', color: '#6B7280' }}>Clicking small thumbnail opens this product</span>
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Display Price</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        value={slideForm.price || ''}
                                        onChange={e => setSlideForm({ ...slideForm, price: e.target.value })}
                                        placeholder="e.g. ₹330"
                                    />
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Original Price</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        value={slideForm.originalPrice || ''}
                                        onChange={e => setSlideForm({ ...slideForm, originalPrice: e.target.value })}
                                        placeholder="e.g. ₹350"
                                    />
                                </div>
                            </div>

                            <div className="form-row mb-3" style={{ display: 'flex', gap: '12px' }}>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Discount Tag</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        value={slideForm.discount || ''}
                                        onChange={e => setSlideForm({ ...slideForm, discount: e.target.value })}
                                        placeholder="e.g. 10% OFF"
                                    />
                                </div>
                                <div className="form-group" style={{ flex: 1 }}>
                                    <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Accent Hue Color</label>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        <input
                                            type="color"
                                            value={slideForm.accent || '#C99738'}
                                            onChange={e => setSlideForm({ ...slideForm, accent: e.target.value })}
                                            style={{ width: '38px', height: '36px', padding: 0, border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                                        />
                                        <input
                                            type="text"
                                            className="form-control"
                                            value={slideForm.accent || '#C99738'}
                                            onChange={e => setSlideForm({ ...slideForm, accent: e.target.value })}
                                            placeholder="#C99738"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="admin-modal__foot" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px', paddingTop: '12px', borderTop: '1px solid #E5E7EB' }}>
                                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowSlideModal(false)}>Cancel</button>
                                <button type="submit" className="btn btn-primary">
                                    <i className="bi bi-check-lg" /> {editingSlideIndex !== null ? 'Update Slide' : 'Add to Carousel'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    )
}
