import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/art-nexus';

interface OldColor {
    colorCode: string;
    colorName: string;
    inStore?: string;
    imageIndex: string;
}

interface OldSize {
    name: string;
    inStore?: string;
}

interface OldProduct {
    _id: mongoose.Types.ObjectId;
    id: string;
    name: string;
    coast: number;
    image?: string[][];
    size?: OldSize[];
    isNew?: boolean;
    compound?: string[];
    care?: string[];
    colors?: OldColor[];
    description?: string | string[];
    order?: number;
}

interface NewProduct {
    id: string;
    groupId: string;
    sku: string;
    name: string;
    price: number;
    colorName: string;
    colorCode: string;
    image: string[];
    size: { name: string; stock: number }[];
    isNew: boolean;
    compound: string[];
    care: string[];
    description: string[];
    order: number;
}

const normalizeDescription = (description: string | string[] | undefined): string[] => {
    if (Array.isArray(description)) return description;
    if (description) return [description];
    return [];
};

const migrate = async (): Promise<void> => {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB');

    const collection = mongoose.connection.collection('products');
    const allDocs = await collection.find({}).toArray() as OldProduct[];

    const toMigrate = allDocs.filter(
        (doc: OldProduct) => Array.isArray(doc.colors) && doc.colors.length > 0,
    );

    if (toMigrate.length === 0) {
        console.log('No documents with colors array found. Nothing to migrate.');
        await mongoose.disconnect();
        return;
    }

    const newDocs: NewProduct[] = [];
    const oldIds: mongoose.Types.ObjectId[] = [];

    for (const old of toMigrate) {
        oldIds.push(old._id);

        for (const color of old.colors!) {
            const groupId = old.id;
            const id = `${groupId}-${color.colorCode}`;
            const imageGroup = old.image?.[Number(color.imageIndex)] ?? [];

            newDocs.push({
                id,
                groupId,
                sku: id,
                name: old.name,
                price: old.coast,
                colorName: color.colorName,
                colorCode: color.colorCode,
                image: imageGroup,
                size: (old.size ?? []).map((s: OldSize) => ({
                    name: s.name,
                    stock: Number(s.inStore) || 0,
                })),
                isNew: old.isNew ?? false,
                compound: old.compound ?? [],
                care: old.care ?? [],
                description: normalizeDescription(old.description),
                order: old.order ?? 0,
            });
        }
    }

    if (newDocs.length > 0) {
        await collection.insertMany(newDocs);
        console.log(`Created ${newDocs.length} new product documents`);
    }

    if (oldIds.length > 0) {
        const result = await collection.deleteMany({ _id: { $in: oldIds } });
        console.log(`Deleted ${result.deletedCount} old product documents`);
    }

    console.log(`Migration complete: ${toMigrate.length} groups processed`);
    await mongoose.disconnect();
};

migrate().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
});
