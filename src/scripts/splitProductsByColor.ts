import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { Product } from '../models/Product.js';
import {
    allocateProductId,
    buildColorSlices,
    galleryRows,
    nextProductOrder,
    normalizeDescription,
} from '../services/splitProductColors.js';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/art-nexus';

function isFlatGallery(image: unknown): boolean {
    return Array.isArray(image) && (image.length === 0 || typeof image[0] === 'string');
}

async function splitProductsByColor() {
    await mongoose.connect(MONGO_URI);
    const products = await Product.find().lean();
    let flattened = 0;
    let created = 0;

    for (const product of products) {
        const doc = product as unknown as Record<string, unknown> & { id: string; name?: string };
        const colors = Array.isArray(doc.colors) ? doc.colors : [];
        const slices = buildColorSlices({
            image: doc.image,
            imageVariants: doc.imageVariants,
            colors,
            isVisible: typeof doc.isVisible === 'boolean' ? doc.isVisible : true,
        });

        if (slices.length === 0) {
            if (typeof doc.isVisible !== 'boolean') {
                await Product.updateOne({ id: doc.id }, { $set: { isVisible: true } });
                flattened += 1;
            }
            continue;
        }

        const alreadySplit = slices.length === 1
            && isFlatGallery(doc.image)
            && typeof doc.isVisible === 'boolean';
        if (alreadySplit) continue;

        const shared = {
            name: String(doc.name ?? ''),
            coast: typeof doc.coast === 'number' ? doc.coast : Number(doc.coast) || 0,
            saleCoast: typeof doc.saleCoast === 'number' && doc.saleCoast > 0
                ? doc.saleCoast
                : null,
            size: Array.isArray(doc.size)
                ? doc.size as { name?: string; inStore?: string }[]
                : [],
            isNew: Boolean(doc.isNew),
            compound: Array.isArray(doc.compound)
                ? doc.compound.filter((item): item is string => typeof item === 'string')
                : [],
            care: Array.isArray(doc.care)
                ? doc.care.filter((item): item is string => typeof item === 'string')
                : [],
            description: normalizeDescription(doc.description),
        };
        const reserved = new Set<string>([doc.id]);

        for (const slice of slices.slice(1)) {
            const sibling = await Product.findOne({
                id: { $ne: doc.id },
                name: shared.name,
                'colors.colorCode': slice.color.colorCode,
                'colors.colorName': slice.color.colorName,
            }).select('id').lean();

            if (sibling) {
                console.log(`Skip ${doc.id} color ${slice.color.colorName}: already ${sibling.id}`);
                continue;
            }

            const id = await allocateProductId(shared.name, reserved);
            await Product.create({
                ...shared,
                id,
                order: await nextProductOrder(),
                image: slice.image,
                imageVariants: slice.imageVariants,
                colors: [slice.color],
                isVisible: slice.isVisible,
            });
            created += 1;
            console.log(`Created ${id} from ${doc.id} (${slice.color.colorName})`);
        }

        await Product.updateOne(
            { id: doc.id },
            {
                $set: {
                    ...shared,
                    image: slices[0].image,
                    imageVariants: slices[0].imageVariants,
                    colors: [slices[0].color],
                    isVisible: slices[0].isVisible,
                },
            },
        );
        flattened += 1;
        const rowCount = galleryRows(doc.image).length;
        console.log(`Flattened ${doc.id} (${rowCount} gallery rows -> 1)`);
    }

    await mongoose.disconnect();
    console.log(`Split complete. Updated ${flattened}, created ${created}.`);
}

splitProductsByColor().catch((error) => {
    console.error(error);
    process.exit(1);
});
