import mongoose from 'mongoose';
import dotenv from 'dotenv';
import axios from 'axios';
import { Product } from '../models/Product.js';
import { processAndStoreImage } from '../services/uploadService.js';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/art-nexus';

async function downloadImage(url: string): Promise<Buffer | null> {
    try {
        const response = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: 30_000,
            maxRedirects: 5,
        });
        return Buffer.from(response.data);
    } catch (error) {
        console.warn(`Skip download ${url}:`, (error as Error).message);
        return null;
    }
}

async function migrateProductImages() {
    await mongoose.connect(MONGO_URI);
    const products = await Product.find().lean();

    for (const product of products) {
        const legacy = product as unknown as {
            id: string;
            image?: string[][];
            imageVariants?: Array<Array<{ full?: string; card?: string; thumb?: string } | undefined>>;
        };
        const image = legacy.image ?? [];
        const imageVariants: Array<Array<{ thumb: string; card: string; full: string }>> = [];
        let changed = false;

        for (let rowIndex = 0; rowIndex < image.length; rowIndex += 1) {
            const row = image[rowIndex] ?? [];
            imageVariants[rowIndex] = imageVariants[rowIndex] ?? [];

            for (let colIndex = 0; colIndex < row.length; colIndex += 1) {
                const url = row[colIndex];
                if (!url || !/^https?:\/\//i.test(url)) continue;

                const existing = legacy.imageVariants?.[rowIndex]?.[colIndex];
                if (existing?.full) continue;

                const buffer = await downloadImage(url);
                if (!buffer) continue;

                try {
                    const variants = await processAndStoreImage(buffer);
                    imageVariants[rowIndex][colIndex] = variants;
                    image[rowIndex][colIndex] = variants.full;
                    changed = true;
                    console.log(`Migrated ${product.id} [${rowIndex}][${colIndex}]`);
                } catch (error) {
                    console.warn(`Failed to process ${product.id} [${rowIndex}][${colIndex}]:`, error);
                }
            }
        }

        if (changed) {
            await Product.updateOne(
                { id: product.id },
                { $set: { image, imageVariants } },
            );
        }
    }

    await mongoose.disconnect();
    console.log('Migration complete');
}

migrateProductImages().catch((error) => {
    console.error(error);
    process.exit(1);
});
