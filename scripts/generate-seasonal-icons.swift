#!/usr/bin/env swift
/**
 * Generate BugRicer holiday-season app icons (Dec 15 – Dec 31 IST).
 *
 * Why separate `/seasonal-icons/` files instead of overwriting `/icon-512.png`:
 * 1. Canonical `/icon-512.png` is used on official PDF receipts (`receiptLogo.ts`).
 * 2. Keeping canonical icons untouched lets `index.html`, `SeasonalContext`, and
 *    `service-worker.js` switch cleanly back to standard icons at 00:00 IST on 1 Jan
 *    with zero redeploy required.
 */

import AppKit
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let scriptDir = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
let publicDir = scriptDir.deletingLastPathComponent().appendingPathComponent("public")
let outDir = publicDir.appendingPathComponent("seasonal-icons")

try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

func loadCGImage(_ url: URL) -> CGImage {
    guard
        let src = CGImageSourceCreateWithURL(url as CFURL, nil),
        let img = CGImageSourceCreateImageAtIndex(src, 0, nil)
    else {
        fputs("Failed to load image: \(url.path)\n", stderr)
        exit(1)
    }
    return img
}

func makeContext(width: Int, height: Int) -> CGContext {
    let cs = CGColorSpace(name: CGColorSpace.sRGB)!
    guard let ctx = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: width * 4,
        space: cs,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else {
        fputs("Failed to create CGContext \(width)x\(height)\n", stderr)
        exit(1)
    }
    ctx.interpolationQuality = .high
    ctx.setShouldAntialias(true)
    ctx.setAllowsAntialiasing(true)
    return ctx
}

func rgba(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1.0) -> CGColor {
    CGColor(srgbRed: r / 255.0, green: g / 255.0, blue: b / 255.0, alpha: a)
}

/**
 * Draw the Santa hat in SVG [0..64 x 0..64] Y-down coordinates.
 * `onLightSurface` adds a subtle cool-slate edge around the white fur cuff and
 * pompom so they stay crisp on white app-icon plates and light browser tabs.
 */
func drawSantaHat(in ctx: CGContext, onLightSurface: Bool) {
    let cs = CGColorSpace(name: CGColorSpace.sRGB)!

    ctx.saveGState()
    // Soft shadow under the hat onto the bug head
    ctx.setShadow(
        offset: CGSize(width: 0, height: 1.4),
        blur: 2.6,
        color: rgba(15, 23, 42, onLightSurface ? 0.24 : 0.38)
    )

    // Main red cap body: M9 47 C12 30 22 14 38 9 C46 7 53 9 57 15 C55 19 53 25 53 31 C53 37 55 42 57 47 Z
    let cap = CGMutablePath()
    cap.move(to: CGPoint(x: 9, y: 47))
    cap.addCurve(to: CGPoint(x: 38, y: 9), control1: CGPoint(x: 12, y: 30), control2: CGPoint(x: 22, y: 14))
    cap.addCurve(to: CGPoint(x: 57, y: 15), control1: CGPoint(x: 46, y: 7), control2: CGPoint(x: 53, y: 9))
    cap.addCurve(to: CGPoint(x: 53, y: 31), control1: CGPoint(x: 55, y: 19), control2: CGPoint(x: 53, y: 25))
    cap.addCurve(to: CGPoint(x: 57, y: 47), control1: CGPoint(x: 53, y: 37), control2: CGPoint(x: 55, y: 42))
    cap.closeSubpath()

    ctx.saveGState()
    ctx.addPath(cap)
    ctx.clip()
    let redGrad = CGGradient(
        colorsSpace: cs,
        colors: [rgba(239, 68, 68), rgba(185, 28, 28), rgba(153, 27, 27)] as CFArray,
        locations: [0.0, 0.65, 1.0]
    )!
    ctx.drawLinearGradient(
        redGrad,
        start: CGPoint(x: 12, y: 8),
        end: CGPoint(x: 56, y: 48),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
    ctx.restoreGState()

    // Subtle fold crease on right side of cap
    ctx.saveGState()
    ctx.setShadow(offset: .zero, blur: 0, color: nil)
    let fold = CGMutablePath()
    fold.move(to: CGPoint(x: 38, y: 9))
    fold.addCurve(to: CGPoint(x: 57, y: 15), control1: CGPoint(x: 46, y: 7), control2: CGPoint(x: 53, y: 9))
    fold.addCurve(to: CGPoint(x: 53, y: 31), control1: CGPoint(x: 55, y: 19), control2: CGPoint(x: 53, y: 25))
    fold.addCurve(to: CGPoint(x: 38, y: 9), control1: CGPoint(x: 48, y: 22), control2: CGPoint(x: 43, y: 14))
    fold.closeSubpath()
    ctx.addPath(fold)
    ctx.setFillColor(rgba(127, 29, 29, 0.30))
    ctx.fillPath()
    ctx.restoreGState()

    let furGrad = CGGradient(
        colorsSpace: cs,
        colors: [rgba(255, 255, 255), rgba(241, 245, 249), rgba(226, 232, 240)] as CFArray,
        locations: [0.0, 0.65, 1.0]
    )!

    // Plush cuff: x=4, y=44, w=56, h=13, rx=6.5
    let cuffRect = CGRect(x: 4, y: 44, width: 56, height: 13)
    let cuffPath = CGPath(roundedRect: cuffRect, cornerWidth: 6.5, cornerHeight: 6.5, transform: nil)
    ctx.saveGState()
    ctx.addPath(cuffPath)
    ctx.clip()
    ctx.drawLinearGradient(
        furGrad,
        start: CGPoint(x: 32, y: 44),
        end: CGPoint(x: 32, y: 57),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
    ctx.restoreGState()

    if onLightSurface {
        ctx.saveGState()
        ctx.setShadow(offset: .zero, blur: 0, color: nil)
        ctx.addPath(cuffPath)
        ctx.setStrokeColor(rgba(148, 163, 184, 0.65))
        ctx.setLineWidth(1.1)
        ctx.strokePath()
        ctx.restoreGState()
    }

    // Pompom: cx=57, cy=15, r=6.5
    let pomCenter = CGPoint(x: 57, y: 15)
    let pomRadius: CGFloat = 6.8
    let pomRect = CGRect(
        x: pomCenter.x - pomRadius,
        y: pomCenter.y - pomRadius,
        width: pomRadius * 2,
        height: pomRadius * 2
    )
    let pomPath = CGPath(ellipseIn: pomRect, transform: nil)
    ctx.saveGState()
    ctx.addPath(pomPath)
    ctx.clip()
    ctx.drawRadialGradient(
        furGrad,
        startCenter: CGPoint(x: pomCenter.x - 2.0, y: pomCenter.y - 2.2),
        startRadius: 0.5,
        endCenter: pomCenter,
        endRadius: pomRadius,
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )
    ctx.restoreGState()

    if onLightSurface {
        ctx.saveGState()
        ctx.setShadow(offset: .zero, blur: 0, color: nil)
        ctx.addPath(pomPath)
        ctx.setStrokeColor(rgba(148, 163, 184, 0.65))
        ctx.setLineWidth(1.1)
        ctx.strokePath()
        ctx.restoreGState()
    }

    ctx.restoreGState()
}

/**
 * Render a high-resolution master mark (bug + Santa hat) and crop tightly around
 * its alpha bounding box into a centered square CGImage.
 */
func renderMasterMark(markCG: CGImage, onLightSurface: Bool) -> CGImage {
    let scale: CGFloat = 2.0 // 2x supersample over 600x680 -> ~1800x1800 master
    let canvasW = Int(900 * scale)
    let canvasH = Int(920 * scale)
    let padX: CGFloat = 150
    let padY: CGFloat = 180

    let ctx = makeContext(width: canvasW, height: canvasH)

    // Work in Y-down coordinates scaled by `scale`
    ctx.translateBy(x: 0, y: CGFloat(canvasH))
    ctx.scaleBy(x: scale, y: -scale)

    // Draw original 600x680 mark upright in Y-down space, clipping out only the
    // two antennae (y < 150 in mark coords) so they tuck cleanly inside the cap
    // while the rounded head dome (y = 150..252) stays visible under the fur brim.
    let markW = CGFloat(markCG.width)
    let markH = CGFloat(markCG.height)
    ctx.saveGState()
    ctx.clip(to: CGRect(x: padX, y: padY + 150, width: markW, height: markH - 150))
    ctx.translateBy(x: padX, y: padY + markH)
    ctx.scaleBy(x: 1, y: -1)
    ctx.draw(markCG, in: CGRect(x: 0, y: 0, width: markW, height: markH))
    ctx.restoreGState()

    // Seat the plush cuff naturally on the bug's head dome (y = 150..252) so the
    // head + white collar gap stay clearly visible above the B body.
    let hatX = padX + 88.0
    let hatY = padY - 114.0
    let hatSize: CGFloat = 404.0
    let pivotX = hatX + hatSize * 0.50
    let pivotY = hatY + hatSize * 0.85
    let angle = -12.0 * CGFloat.pi / 180.0

    ctx.saveGState()
    ctx.translateBy(x: pivotX, y: pivotY)
    ctx.rotate(by: angle)
    ctx.translateBy(x: -hatSize * 0.50, y: -hatSize * 0.85)
    ctx.scaleBy(x: hatSize / 64.0, y: hatSize / 64.0)
    drawSantaHat(in: ctx, onLightSurface: onLightSurface)
    ctx.restoreGState()

    let full = ctx.makeImage()!

    // Find tight non-transparent bounding box in pixel space
    let data = ctx.data!.assumingMemoryBound(to: UInt8.self)
    var minX = canvasW, minY = canvasH, maxX = 0, maxY = 0
    for y in 0..<canvasH {
        let row = y * canvasW * 4
        for x in 0..<canvasW {
            let a = data[row + x * 4 + 3]
            if a > 8 {
                if x < minX { minX = x }
                if y < minY { minY = y }
                if x > maxX { maxX = x }
                if y > maxY { maxY = y }
            }
        }
    }

    let bw = maxX - minX + 1
    let bh = maxY - minY + 1
    let cropped = full.cropping(to: CGRect(x: minX, y: minY, width: bw, height: bh))!

    // Center into a square master image so scaling preserves aspect ratio cleanly
    let side = max(bw, bh)
    let sqCtx = makeContext(width: side, height: side)
    let dx = CGFloat(side - bw) / 2.0
    // slight visual centering bias downward because the tall tilted hat has lower visual mass than the body
    let dy = CGFloat(side - bh) / 2.0
    sqCtx.draw(cropped, in: CGRect(x: dx, y: dy, width: CGFloat(bw), height: CGFloat(bh)))
    return sqCtx.makeImage()!
}

/** Render square icon of `size x size` using 2x supersampling before final downsample. */
func renderIconSquare(
    master: CGImage,
    size: Int,
    background: CGColor?,
    contentRatio: CGFloat
) -> CGImage {
    let superSize = max(size * 4, 256)
    let superCtx = makeContext(width: superSize, height: superSize)
    if let bg = background {
        superCtx.setFillColor(bg)
        superCtx.fill(CGRect(x: 0, y: 0, width: superSize, height: superSize))
    }
    let inner = CGFloat(superSize) * contentRatio
    let offset = (CGFloat(superSize) - inner) / 2.0
    superCtx.draw(master, in: CGRect(x: offset, y: offset, width: inner, height: inner))
    let hi = superCtx.makeImage()!

    let outCtx = makeContext(width: size, height: size)
    outCtx.draw(hi, in: CGRect(x: 0, y: 0, width: size, height: size))
    return outCtx.makeImage()!
}

func pngData(from cgImage: CGImage) -> Data {
    let data = NSMutableData()
    guard let dest = CGImageDestinationCreateWithData(
        data,
        UTType.png.identifier as CFString,
        1,
        nil
    ) else {
        fputs("Failed to create PNG destination\n", stderr)
        exit(1)
    }
    CGImageDestinationAddImage(dest, cgImage, nil)
    guard CGImageDestinationFinalize(dest) else {
        fputs("Failed to finalize PNG\n", stderr)
        exit(1)
    }
    return data as Data
}

func savePNG(_ cgImage: CGImage, name: String) {
    let url = outDir.appendingPathComponent(name)
    try! pngData(from: cgImage).write(to: url)
    print("wrote seasonal-icons/\(name) (\(cgImage.width)x\(cgImage.height))")
}

/** Write a standard multi-frame ICO file with embedded PNG images (16x16, 32x32, 48x48). */
func saveICO(frames: [(size: Int, png: Data)], name: String) {
    var ico = Data()
    func appendU16(_ v: UInt16) {
        var le = v.littleEndian
        withUnsafeBytes(of: &le) { ico.append(contentsOf: $0) }
    }
    func appendU32(_ v: UInt32) {
        var le = v.littleEndian
        withUnsafeBytes(of: &le) { ico.append(contentsOf: $0) }
    }

    // ICONDIR header (6 bytes)
    appendU16(0) // reserved
    appendU16(1) // type = 1 (ICO)
    appendU16(UInt16(frames.count))

    var offset = 6 + frames.count * 16
    for f in frames {
        let dim = UInt8(f.size >= 256 ? 0 : f.size)
        ico.append(dim)          // width
        ico.append(dim)          // height
        ico.append(0)            // palette colors
        ico.append(0)            // reserved
        appendU16(1)             // color planes
        appendU16(32)            // bits per pixel
        appendU32(UInt32(f.png.count))
        appendU32(UInt32(offset))
        offset += f.png.count
    }
    for f in frames {
        ico.append(f.png)
    }

    let url = outDir.appendingPathComponent(name)
    try! ico.write(to: url)
    print("wrote seasonal-icons/\(name) (\(frames.map { "\($0.size)x\($0.size)" }.joined(separator: ", ")))")
}

let blackSrc = loadCGImage(publicDir.appendingPathComponent("brand/bugricer-mark-black.png"))
let whiteSrc = loadCGImage(publicDir.appendingPathComponent("brand/bugricer-mark-white.png"))

let masterBlackOnLight = renderMasterMark(markCG: blackSrc, onLightSurface: true)
let masterWhiteOnDark = renderMasterMark(markCG: whiteSrc, onLightSurface: false)
let whiteBG = rgba(255, 255, 255, 1.0)

// 1. Browser tab favicons (transparent, bold fill for tiny tab strip)
savePNG(renderIconSquare(master: masterWhiteOnDark, size: 64, background: nil, contentRatio: 0.88), name: "favicon-dark.png")
savePNG(renderIconSquare(master: masterBlackOnLight, size: 64, background: nil, contentRatio: 0.88), name: "favicon-light.png")
savePNG(renderIconSquare(master: masterBlackOnLight, size: 64, background: nil, contentRatio: 0.88), name: "favicon.png")

// Multi-size favicon.ico (rounded white badge so it stays legible on any OS taskbar/notification tray)
let icoFrames: [(Int, Data)] = [16, 32, 48].map { sz in
    let superSz = 256
    let ctx = makeContext(width: superSz, height: superSz)
    let plate = CGPath(
        roundedRect: CGRect(x: 8, y: 8, width: superSz - 16, height: superSz - 16),
        cornerWidth: 56,
        cornerHeight: 56,
        transform: nil
    )
    ctx.addPath(plate)
    ctx.setFillColor(whiteBG)
    ctx.fillPath()
    let inner = CGFloat(superSz) * 0.78
    let off = (CGFloat(superSz) - inner) / 2.0
    ctx.draw(masterBlackOnLight, in: CGRect(x: off, y: off, width: inner, height: inner))
    let hi = ctx.makeImage()!
    let out = makeContext(width: sz, height: sz)
    out.draw(hi, in: CGRect(x: 0, y: 0, width: sz, height: sz))
    return (sz, pngData(from: out.makeImage()!))
}
saveICO(frames: icoFrames, name: "favicon.ico")

// 2. iOS Home Screen & PWA `any` icons (solid white background matching canonical icons)
savePNG(renderIconSquare(master: masterBlackOnLight, size: 180, background: whiteBG, contentRatio: 0.78), name: "apple-touch-icon.png")
savePNG(renderIconSquare(master: masterBlackOnLight, size: 192, background: whiteBG, contentRatio: 0.78), name: "icon-192.png")
savePNG(renderIconSquare(master: masterBlackOnLight, size: 512, background: whiteBG, contentRatio: 0.78), name: "icon-512.png")

// 3. Android/WebAPK `maskable` icons (strictly inside W3C 80% safe circle so hat & legs never clip)
savePNG(renderIconSquare(master: masterBlackOnLight, size: 192, background: whiteBG, contentRatio: 0.58), name: "icon-maskable-192.png")
savePNG(renderIconSquare(master: masterBlackOnLight, size: 512, background: whiteBG, contentRatio: 0.58), name: "icon-maskable-512.png")

// 4. Push & desktop notification icons (transparent background matching canonical notification-icon.png)
savePNG(renderIconSquare(master: masterBlackOnLight, size: 192, background: nil, contentRatio: 0.82), name: "notification-icon.png")
savePNG(renderIconSquare(master: masterBlackOnLight, size: 96, background: nil, contentRatio: 0.82), name: "notification-icon-96.png")

// 5. High-res standalone marks for in-app avatars & install cards (`BrandAvatar`, `PWAEngagementPrompt`)
savePNG(renderIconSquare(master: masterBlackOnLight, size: 512, background: nil, contentRatio: 0.94), name: "mark-black.png")
savePNG(renderIconSquare(master: masterWhiteOnDark, size: 512, background: nil, contentRatio: 0.94), name: "mark-white.png")
